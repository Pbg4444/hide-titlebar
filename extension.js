import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import Meta from 'gi://Meta';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

const RUN_DELAY_MS = 50;

export default class HideTitlebar extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._applied = new Set();
        this._tracked = new Map();
        this._timeouts = new Set();

        this._createdId = global.display.connect('window-created',
            (_display, window) => this._track(window));
        this._settingsId = this._settings.connect('changed::targets',
            () => this._checkAll());

        global.get_window_actors().forEach(actor =>
            this._track(actor.get_meta_window()));
    }

    disable() {
        if (this._createdId) {
            global.display.disconnect(this._createdId);
            this._createdId = 0;
        }
        if (this._settingsId) {
            this._settings.disconnect(this._settingsId);
            this._settingsId = 0;
        }

        for (const [window, ids] of this._tracked) {
            for (const id of ids) {
                try {
                    window.disconnect(id);
                } catch (e) {}
            }
        }
        this._tracked.clear();

        this._timeouts.forEach(id => GLib.source_remove(id));
        this._timeouts.clear();

        this._applied = null;
        this._settings = null;
    }

    _track(window) {
        if (!window || this._tracked.has(window))
            return;

        const ids = [
            window.connect('notify::title', () => this._check(window)),
            window.connect('notify::wm-class', () => this._check(window)),
            window.connect('unmanaged', () => this._tracked.delete(window)),
        ];
        this._tracked.set(window, ids);

        this._check(window);
    }

    _checkAll() {
        for (const window of this._tracked.keys())
            this._check(window);
    }

    _check(window) {
        const title = (window.get_title() ?? '').toLowerCase();
        const appClass = (window.get_wm_class() ?? '').toLowerCase();
        const appId = (window.get_gtk_application_id() ?? '').toLowerCase();
        const targets = this._settings.get_value('targets').deep_unpack();

        for (const [pattern, command] of targets) {
            if (!pattern)
                continue;

            const needle = pattern.toLowerCase();
            if (!title.includes(needle) &&
                !appClass.includes(needle) &&
                !appId.includes(needle))
                continue;

            const key = `${window.get_stable_sequence()}:${pattern}`;
            if (this._applied.has(key))
                continue;
            this._applied.add(key);

            this._applyLater(window, command);
        }
    }

    _applyLater(window, command) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RUN_DELAY_MS, () => {
            this._timeouts.delete(id);
            this._apply(window, command);
            return GLib.SOURCE_REMOVE;
        });
        this._timeouts.add(id);
    }

    _apply(window, command) {
        if (window.get_client_type() === Meta.WindowClientType.WAYLAND) {
            try {
                window.make_fullscreen();
            } catch (e) {
                console.error(`[hide-titlebar] fullscreen failed: ${e.message}`);
            }
        } else {
            this._run(command);
        }
    }

    _run(command) {
        try {
            const argv = GLib.shell_parse_argv(command)[1];
            Gio.Subprocess.new(argv, Gio.SubprocessFlags.NONE);
        } catch (e) {
            console.error(`[hide-titlebar] failed to run "${command}": ${e.message}`);
        }
    }
}
