import Adw from 'gi://Adw';

import { ExtensionPreferences, gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { addListEditor, listInstalledApps } from './lib/listEditor.js';
import { normalizeName } from './lib/patterns.js';

export default class HideTitlebarPreferences extends ExtensionPreferences {
  fillPreferencesWindow(window) {
    // Keeps the settings alive for as long as the window is open.
    window._settings = this.getSettings();
    window.set_default_size(620, 700);

    const page = new Adw.PreferencesPage({
      title: _('Hide Titlebar'),
      icon_name: 'preferences-system-symbolic',
    });
    window.add(page);

    addListEditor(window, page, window._settings, {
      key: 'windows',
      normalize: normalizeName,
      title: _('Target windows'),
      description: _('Windows whose title, app name, WM class or app ID matches one of these entries go fullscreen, which hides their titlebar. Use * for any text and ? for one character, e.g. “Minecraft*” or “*Unity*”.'),
      addTitle: _('Add a window'),
      picker: {
        title: _('Choose from installed apps'),
        subtitle: _('Search by name or desktop ID'),
        items: listInstalledApps(),
      },
      manualTitle: _('Window title, app name, WM class or app ID (wildcards: * ?)'),
    });
  }
}
