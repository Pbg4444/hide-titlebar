import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { ExtensionPreferences, gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

function generateCommand(pattern) {
    return `wmctrl -r "${pattern}" -b add,fullscreen,remove,decorated`;
}

export default class HideTitlebarPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();

        // Input section
        const inputGroup = new Adw.PreferencesGroup({
            title: _('Add Window'),
        });

        const entry = new Gtk.Entry({
            placeholder_text: 'Window name',
        });

        const listBox = new Gtk.ListBox({
            selection_mode: Gtk.SelectionMode.NONE,
            css_classes: ['boxed-list'],
        });

        const rebuildList = () => {
            let child = listBox.get_first_child();
            while (child) {
                const next = child.get_next_sibling();
                listBox.remove(child);
                child = next;
            }

            const targets = settings.get_value('targets').deep_unpack();
            targets.forEach((target, idx) => {
                const [pattern] = target;
                const row = new Adw.ActionRow({ title: pattern });

                const deleteBtn = new Gtk.Button({
                    icon_name: 'edit-delete-symbolic',
                    valign: Gtk.Align.CENTER,
                });

                // Use a closure to capture current values
                const makeDeleteHandler = (index) => {
                    return () => {
                        log(`Delete button clicked for index ${index}`);
                        const current = settings.get_value('targets').deep_unpack();
                        if (index >= 0 && index < current.length) {
                            current.splice(index, 1);
                            settings.set_value('targets', new GLib.Variant('a(ss)', current));
                            rebuildList();
                        }
                    };
                };

                deleteBtn.connect('clicked', makeDeleteHandler(idx));
                row.add_suffix(deleteBtn);
                listBox.append(row);
            });
        };

        rebuildList();
        settings.connect('changed::targets', rebuildList);

        const addBtn = new Gtk.Button({
            label: 'Add',
            css_classes: ['suggested-action'],
        });

        const doAdd = () => {
            const text = entry.get_text().trim();
            if (text.length > 0) {
                log(`Add button clicked with text: ${text}`);
                try {
                    const current = settings.get_value('targets').deep_unpack();
                    current.push([text, generateCommand(text)]);
                    settings.set_value('targets', new GLib.Variant('a(ss)', current));
                    entry.set_text('');
                } catch (e) {
                    logError(e, 'Error adding window');
                }
            }
        };

        addBtn.connect('clicked', doAdd);

        entry.connect('activate', doAdd);

        const inputBox = new Gtk.Box({ spacing: 6 });
        inputBox.append(entry);
        inputBox.append(addBtn);
        inputGroup.add(inputBox);

        // List section
        const listGroup = new Adw.PreferencesGroup({
            title: _('Target Windows'),
        });

        listGroup.add(listBox);

        page.add(inputGroup);
        page.add(listGroup);
        window.add(page);
    }
}
