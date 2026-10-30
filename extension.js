import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import Meta from 'gi://Meta';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';

const LOG_PREFIX = '[hide-titlebar]';
const KEY = 'windows';
const RUN_DELAY_MS = 50;

const patternCache = new Map();

const attempt = (fn, fallback) => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

const normalize = value => (value ?? '').trim().toLowerCase().replace(/\.desktop$/, '');

const normalizePattern = value => {
  const lowered = (value ?? '').trim().toLowerCase();
  const stripped = lowered.replace(/\.desktop$/, '');
  return /^[*?]*$/.test(stripped) ? lowered : stripped;
};

const compilePattern = pattern => {
  let regex = patternCache.get(pattern);
  if (!regex) {
    const source = pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    regex = new RegExp(`^${source}$`, 'is');
    patternCache.set(pattern, regex);
  }
  return regex;
};

const compilePatterns = values => values.map(normalizePattern).filter(Boolean).map(compilePattern);

const isWayland = window => window.get_client_type() === Meta.WindowClientType.WAYLAND;

const fullscreenWithWmctrl = title =>
  Gio.Subprocess.new(['wmctrl', '-r', title, '-b', 'add,fullscreen'], Gio.SubprocessFlags.NONE);

export default class HideTitlebar extends Extension {
  enable() {
    this._settings = this.getSettings();
    this._tracker = Shell.WindowTracker.get_default();
    this._tracked = new Map();
    this._applied = new Set();
    this._timeouts = new Set();

    this._createdId = global.display.connect('window-created',
      (_display, window) => this._track(window));
    this._settingsId = this._settings.connect(`changed::${KEY}`, () => this._checkAll());

    global.get_window_actors().forEach(actor => this._track(actor.get_meta_window()));
  }

  disable() {
    global.display.disconnect(this._createdId);
    this._settings.disconnect(this._settingsId);

    for (const [window, ids] of this._tracked) {
      ids.forEach(id => attempt(() => window.disconnect(id)));
    }
    this._timeouts.forEach(id => GLib.Source.remove(id));

    this._settings = null;
    this._tracker = null;
    this._tracked = null;
    this._applied = null;
    this._timeouts = null;
  }

  _track(window) {
    if (!window || this._tracked.has(window)) {
      return;
    }

    const check = () => this._check(window);
    this._tracked.set(window, [
      window.connect('notify::title', check),
      window.connect('notify::wm-class', check),
      window.connect('unmanaged', () => this._untrack(window)),
    ]);

    this._check(window);
  }

  _untrack(window) {
    this._tracked.delete(window);
    this._applied.delete(window);
  }

  _checkAll() {
    this._tracked.forEach((_ids, window) => this._check(window));
  }

  _check(window) {
    if (this._applied.has(window) || !this._matches(window)) {
      return;
    }
    this._applied.add(window);
    this._applyLater(window);
  }

  _matches(window) {
    const patterns = compilePatterns(this._settings.get_strv(KEY));
    const candidates = this._candidates(window);
    return patterns.some(regex => candidates.some(candidate => regex.test(candidate)));
  }

  _candidates(window) {
    const app = this._tracker.get_window_app(window);
    const values = [
      window.get_title(),
      window.get_wm_class(),
      window.get_gtk_application_id(),
      app?.get_id(),
      app?.get_name(),
    ];
    return [...new Set(values.map(normalize).filter(Boolean))];
  }

  _applyLater(window) {
    const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RUN_DELAY_MS, () => {
      this._timeouts.delete(id);
      this._apply(window);
      return GLib.SOURCE_REMOVE;
    });
    this._timeouts.add(id);
  }

  _apply(window) {
    try {
      this._hideTitlebar(window);
    } catch (e) {
      console.error(`${LOG_PREFIX} failed to hide titlebar: ${e.message}`);
    }
  }

  _hideTitlebar(window) {
    if (isWayland(window)) {
      window.make_fullscreen();
      return;
    }

    const title = window.get_title();
    if (title) {
      fullscreenWithWmctrl(title);
    }
  }
}
