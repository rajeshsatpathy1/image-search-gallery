globalThis.ISG.css = `
:host { all: initial; color-scheme: dark; }
* { box-sizing: border-box; }
.root {
  position: fixed; inset: 0; z-index: 2147483647; display: grid;
  grid-template: 56px 1fr / 1fr 0; background: #111214; color: #e8e9eb;
  font: 14px/1.4 system-ui, "Segoe UI", sans-serif; outline: none;
  transition: grid-template-columns .2s ease;
}
.root[hidden] { display: none; }
.root.panel-open { grid-template-columns: 1fr clamp(260px, 30vw, 440px); }
@media (prefers-reduced-motion: reduce) { .root { transition: none; } }

.bar { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; padding: 0 12px; min-width: 0; }
.info { flex: 1; min-width: 0; padding: 0 4px; }
.title, .site { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.title { font-weight: 600; }
.site { color: #a5a8ae; font-size: 12px; }
.count { color: #a5a8ae; font-variant-numeric: tabular-nums; white-space: nowrap; margin-right: 4px; }

button, a.btn, select {
  font: inherit; color: inherit; background: #26282c; border: 0; border-radius: 8px;
  height: 36px; padding: 0 12px; cursor: pointer; text-decoration: none; white-space: nowrap;
  display: inline-flex; align-items: center; justify-content: center; flex: none;
}
select { padding: 0 6px; }
button:hover, a.btn:hover, select:hover { background: #363940; }
button[aria-pressed="true"] { background: #e8e9eb; color: #111214; }
button:disabled { opacity: .25; cursor: default; }
:focus-visible { outline: 2px solid #8ab4f8; outline-offset: 2px; }
[hidden] { display: none !important; }

.stage { position: relative; overflow: hidden; min-width: 0; min-height: 0; user-select: none; }
.stage img { position: absolute; left: 50%; top: 50%; max-width: none; transform-origin: 0 0; cursor: zoom-in; }
.stage.zoomed img { cursor: grab; }
.stage.dragging img { cursor: grabbing; }
.nav { position: absolute; top: 50%; translate: 0 -50%; width: 48px; height: 72px; padding: 0; font-size: 28px; background: #26282ccc; z-index: 1; }
.prev { left: 12px; }
.next { right: 12px; }
.note {
  position: absolute; bottom: 16px; left: 50%; translate: -50% 0; z-index: 1; pointer-events: none;
  background: #26282ce6; padding: 6px 12px; border-radius: 8px; max-width: 90%; text-align: center;
}
.loading { position: absolute; top: 0; left: 0; right: 0; height: 2px; background: #8ab4f8; animation: pulse 1s infinite alternate; z-index: 1; }
@keyframes pulse { from { opacity: .2; } to { opacity: 1; } }

.panel { overflow: hidden auto; min-width: 0; min-height: 0; visibility: hidden; }
.panel-open .panel { visibility: visible; padding: 0 12px 12px; }
.panel-head { position: sticky; top: 0; background: #111214; padding: 4px 0 10px; display: flex; gap: 8px; align-items: center; z-index: 1; }
.panel-title { flex: 1; font-weight: 600; min-width: 0; }
.grid { columns: 2; column-gap: 8px; }
.grid button { display: block; width: 100%; height: auto; padding: 0; margin: 0 0 8px; overflow: hidden; break-inside: avoid; }
.grid button.text { padding: 10px; }
.grid img { display: block; width: 100%; height: auto; }
.grid button[aria-current="true"] { outline: 3px solid #8ab4f8; outline-offset: 0; }
.grid button[aria-current="true"] img { opacity: .75; }
.message { color: #a5a8ae; padding: 8px 0; }
@media (max-width: 700px) { .bar .wide { display: none; } }
`;
