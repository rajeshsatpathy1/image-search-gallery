# Image Search Gallery

A Chrome extension that turns Google Images into a photo gallery. Click a result and it
opens large. Move with the arrow keys, and open related images only when you want them.

## Install

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and choose this folder.
3. Search on [Google Images](https://www.google.com/imghp) and click any picture.

Click the toolbar icon to turn the gallery off or on. Ctrl-click still does what Google normally does.

## Keys

| Key | Action |
| --- | --- |
| ← / → | Previous / next image |
| R | Show or hide related images |
| M | Images related to the one on screen, from inside a related set |
| Backspace | Leave the related set, back to where you were |
| Space | Start or pause the slideshow |
| Scroll, + / −, double-click | Zoom (drag to pan, 0 to reset) |
| V | Open the source page |
| Esc | Step back: zoom, related set, panel, then close |

← / → moves through the search results, loading more as you go. After you pick a related
image it moves through that related set only, and stops at both ends.

## How it works

- `src/parser.js` reads full-size image links from the data Google embeds in its pages.
- `src/source.js` loads further result pages and related images from Google.
- `src/gallery.js` is the viewer. `src/content.js` opens it on click.

There is no build step, no tracking, and no server. The only permission is `storage`, for the
on/off switch. Full-size images load directly from the sites that host them.

Google does not document its page format, so a change on their side can break this.
`src/parser.js` is the first place to look.

## Tests

```
npm test
```
