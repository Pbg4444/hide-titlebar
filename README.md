# Hide Titlebar

GNOME Shell extension that gets rid of the titlebar of the apps you choose by making their windows fullscreen as soon as they open. It is meant for games and other apps that have no fullscreen option of their own.

Choose the apps in the extension's preferences. An entry is compared with the window's title and WM class and with the app's name and desktop ID. Case doesn't matter, `*` stands for any text and `?` for one character: `Minecraft*` matches every window whose title starts with “Minecraft”.

Each window is made fullscreen only once, so you can still leave fullscreen by hand. X11 dialogs and fixed-size windows, such as splash screens, are skipped.

## Install

Needs GNOME 50 or 51 and `make`.

```sh
git clone https://github.com/Pbg4444/hide-titlebar.git
cd hide-titlebar
make install
```

Log out and back in, then enable it:

```sh
gnome-extensions enable hide-titlebar@pbg4444
```
