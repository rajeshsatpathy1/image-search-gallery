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
| L | Large images only (2 megapixels or more), on or off |
| M | Images related to the one on screen, from inside a related set |
| Backspace | Leave the related set, back to where you were |
| Space | Start or pause the slideshow |
| Scroll, + / −, double-click | Zoom (drag to pan, 0 to reset) |
| V | Open the source page |
| Esc | Step back: zoom, related set, panel, then close |

← / → moves through the search results, loading more as you go. After you pick a related
image it moves through that related set only, and stops at both ends.

**Large only** hides smaller search results and related images, and asks Google for more large
ones. The choice is remembered. An image you click always opens, whatever its size. To change
the limit, edit `largePixels` in `src/google-config.js`.

## How it works

- `src/google-config.js` holds every assumption about Google's pages.
- `src/parser.js` reads full-size image links from the data Google embeds in its pages.
- `src/source.js` loads further result pages and related images from Google.
- `src/gallery.js` is the viewer. `src/content.js` opens it on click.

There is no build step, no tracking, and no server. The only permission is `storage`, for the
on/off and Large only switches. Full-size images load directly from the sites that host them.

## When Google changes something

Google does not document its page format and changes it every year or so. The extension is
built so that a change costs a feature at most, never the page: a click it cannot handle
goes to Google as usual.

| What changed before | What happens here if it happens again |
| --- | --- |
| Class and attribute names (often) | Handled: results are recognised by matching pictures to the page's data |
| Where the image data sits, and its layout (February 2020) | Mostly handled: the data is found by its shape, not its place. A completely new format needs a fix in `src/parser.js` |
| The address of image search (`tbm=isch` became `udm=2`) | Quick fix: one line in `imageSearchParams` |
| Trusted Types rules against injected HTML (2021) | Not affected: no HTML strings are used |
| Paging parameters (`num=100` dropped in 2025) | The gallery stops at the images already on the page. Quick fix: `resultsUrl` |
| Country domains merged into google.com (2025) | Not affected. A new domain needs a line in `manifest.json` |
| The related images request (undocumented) | The panel offers Google's own instead. Quick fix: `relatedUrl` |

Quick fixes all go in `src/google-config.js`. After an edit, press the reload icon on
`chrome://extensions`.

**How to tell:** a **!** on the toolbar icon means the page was not understood. The page's
console (F12) then has a line starting `[Image Search Gallery]` that says which part failed:
`results` is the markup, `fullSizeLinks` is the data.

## Tests

```
npm test
```
