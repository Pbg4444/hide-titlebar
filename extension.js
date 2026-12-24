import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

import { createNameMatcher, normalizeName } from './lib/patterns.js';

const WINDOWS_KEY = 'windows';

// Gives new windows time to finish their own setup first.
const APPLY_DELAY_MS = 50;

const windowNames = window => {
  const app = Shell.WindowTracker.get_default().get_window_app(window);
  return [
    window.get_title(),
    window.get_wm_class(),
    window.get_gtk_application_id(),
    app?.get_id(),
    app?.get_name(),
  ].map(normalizeName).filter(Boolean);
};

const fillsDisplay = window => {
  const [width, height] = global.display.get_size();
  const rect = window.frame_rect_to_client_rect(window.get_frame_rect());
  return rect.width >= width && rect.height >= height;
};

// Mutter refuses fullscreen requests from X11 dialogs and fixed-size windows
// such as splash screens, but make_fullscreen() skips that check.
const canFullscreen = window =>
  window.get_client_type() !== Meta.WindowClientType.X11 ||
  (window.get_window_type() === Meta.WindowType.NORMAL &&
    (window.resizeable || fillsDisplay(window)));

export default class HideTitlebar extends Extension {
  enable() {
    this._settings = this.getSettings();
    this._windows = new Map();

    this._settings.connectObject(`changed::${WINDOWS_KEY}`, () => {
      this._loadPatterns();
      [...this._windows.keys()].forEach(window => this._check(window));
    }, this);
    this._loadPatterns();

    global.display.connectObject('window-created',
      (_display, window) => this._track(window), this);
    global.get_window_actors().forEach(actor => this._track(actor.get_meta_window()));
  }

  disable() {
    global.display.disconnectObject(this);
    this._settings.disconnectObject(this);
    [...this._windows.keys()].forEach(window => this._untrack(window));

    this._windows = null;
    this._matches = null;
    this._settings = null;
  }

  _loadPatterns() {
    this._matches = createNameMatcher(this._settings.get_strv(WINDOWS_KEY));
  }

  _track(window) {
    if (!window || this._windows.has(window)) {
      return;
    }

    this._windows.set(window, { handled: false, timeoutId: 0 });
    window.connectObject(
      'notify::title', () => this._check(window),
      'notify::wm-class', () => this._check(window),
      'unmanaged', () => this._untrack(window),
      this);
    this._check(window);
  }

  _untrack(window) {
    const { timeoutId } = this._windows.get(window);
    if (timeoutId) {
      GLib.Source.remove(timeoutId);
    }
    window.disconnectObject(this);
    this._windows.delete(window);
  }

  // Each window is handled once, so leaving fullscreen by hand sticks.
  _check(window) {
    const state = this._windows.get(window);
    if (state.handled || !this._matches(windowNames(window))) {
      return;
    }

    state.handled = true;
    state.timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, APPLY_DELAY_MS, () => {
      state.timeoutId = 0;
      if (canFullscreen(window)) {
        window.make_fullscreen();
      }
      return GLib.SOURCE_REMOVE;
    });
  }
}
