// The front screen (the world view) in the editor:
//  • FrontPagePanel: every word on it, and the opening present
//  • ScenePanel: a live preview of the world where you drag, resize and hide each piece
// Both save into src/data/site.json; the site rebuilds in about a minute.
import { useEffect, useRef, useState } from 'preact/hooks';
import { SCREEN_DEFAULTS, withDefaults } from '../data/screen.js';
import { leaders, transformOf, isMoved, imageTag, addedPieces } from '../lib/placement.js';
import { toBase64 } from './github.js';

const SITE_JSON = 'src/data/site.json';
const clone = (x) => JSON.parse(JSON.stringify(x));
const saveSiteJson = (data) => ({ path: SITE_JSON, text: JSON.stringify(data, null, 2) + '\n' });

function SaveBar({ busy, onSave, dirty, extra }) {
  return (
    <div class="row between sticky-actions">
      <span class="muted">{dirty ? 'You have unsaved changes.' : ''}</span>
      <div class="row">
        {extra}
        <button class="btn primary" onClick={onSave} disabled={busy || !dirty}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

/* ───────────────────────── Front page text ───────────────────────── */

export function FrontPagePanel({ gh, siteData, saved, notify, siteUrl }) {
  const start = () => withDefaults(siteData.screen);
  const [s, setS] = useState(start);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(s) !== JSON.stringify(start());
  const set = (k, v) => setS((o) => ({ ...o, [k]: v }));
  const setIn = (g, k, v) => setS((o) => ({ ...o, [g]: { ...o[g], [k]: v } }));
  const D = SCREEN_DEFAULTS;

  // one text box; empty = back to the default (shown greyed out)
  const field = ({ label, k, g, hint }) => {
    const v = g ? s[g][k] : s[k];
    const d = g ? D[g][k] : D[k];
    return (
      <label>
        {label} {hint && <em>{hint}</em>}
        <input value={v === d ? '' : v} placeholder={d} onInput={(e) => (g ? setIn(g, k, e.target.value || d) : set(k, e.target.value || d))} />
      </label>
    );
  };

  const save = async () => {
    setBusy(true);
    try {
      const sha = await gh.commit([saveSiteJson({ ...siteData, screen: s })], 'Update front page text');
      await saved(sha, 'Front page saved!');
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  const p = s.present;
  return (
    <section>
      <h2>Front page</h2>
      <p class="muted">
        Every word on the main screen. Empty boxes use the grey example text. The bottom “changes in progress” line is in <strong>Site text</strong>
        , and what the cabin says is in <strong>World & zones</strong>.
      </p>

      <fieldset>
        <legend>The opening present</legend>
        <label class="check">
          <input type="checkbox" checked={!!p.enabled} onChange={(e) => setIn('present', 'enabled', e.target.checked)} />
          Show the wrapped present when someone first opens the site (once per visit)
        </label>
        <div class="grid2">
          {field({ label: 'Gift tag: To', g: 'present', k: 'to' })}
          {field({ label: 'Gift tag: From', g: 'present', k: 'from' })}
        </div>
        <label>
          Gift tag message <em>one line per row</em>
          <textarea
            rows={3}
            value={(Array.isArray(p.message) ? p.message : [p.message]).join('\n')}
            onInput={(e) => setIn('present', 'message', e.target.value.split('\n'))}
          />
        </label>
        <div class="grid3">
          {field({ label: 'Stamp', g: 'present', k: 'stamp' })}
          {field({ label: 'Date label', g: 'present', k: 'finishLabel' })}
          <label>
            Finished-by date <em>the countdown counts to it</em>
            <input type="date" value={p.finish} onInput={(e) => setIn('present', 'finish', e.target.value || D.present.finish)} />
          </label>
        </div>
        {field({ label: 'Ribbon text', g: 'present', k: 'ribbon', hint: 'repeats along both ribbons' })}
        <div class="grid2">
          {field({ label: 'Button (computer)', g: 'present', k: 'button' })}
          {field({ label: 'Button (phone)', g: 'present', k: 'buttonTouch' })}
        </div>
        <p class="muted">
          <a href={`${siteUrl}?present`} target="_blank" rel="noopener">
            See the present on the live site ↗
          </a>{' '}
          (shows what's published, so save first and wait for “Live ✓”).
        </p>
      </fieldset>

      <fieldset>
        <legend>Corners of the screen</legend>
        <div class="grid2">
          {field({ label: 'Badge, small word', g: 'brand', k: 'small' })}
          {field({ label: 'Badge, big word', g: 'brand', k: 'big' })}
          {field({ label: 'List view button', k: 'listButton' })}
          {field({ label: 'Clock label', k: 'clockLabel', hint: 'before the time' })}
          {field({ label: 'Hint (computer)', k: 'hint' })}
          {field({ label: 'Hint (phone)', k: 'hintTouch' })}
        </div>
      </fieldset>

      <fieldset>
        <legend>When you point at or click something</legend>
        <div class="grid2">
          {field({ label: 'Go-in hint (computer)', k: 'goIn' })}
          {field({ label: 'Go-in hint (phone)', k: 'goInTouch' })}
          {field({ label: 'Not-live-yet label', k: 'comingSoonLabel' })}
          {field({ label: 'Not-live-yet message', k: 'comingSoonMessage', hint: 'pops up on click' })}
          {field({ label: 'Cabin name', k: 'lockedName' })}
          {field({ label: 'Cabin pop-up title', k: 'lockedTitle' })}
          {field({ label: 'Terminal back button', k: 'backButton' })}
        </div>
      </fieldset>
      <SaveBar busy={busy} dirty={dirty} onSave={save} />
    </section>
  );
}

/* ───────────────────────── Scene layout ───────────────────────── */

const pretty = (n) => String(n).replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
const slugOf = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'picture';
const LAYER_NAMES = { '1-sky': 'Sky', '2-far': 'Far away', '3-mountains': 'Mountains', '4-water': 'Water', '5-ground': 'Ground', '6-lights': 'Lights (glow at night)' };
const SVGNS = 'http://www.w3.org/2000/svg';

/** a picture from the computer → what we upload, plus its size (huge ones are shrunk to 3840px) */
async function prepareImage(file) {
  if (file.size > 20e6) throw new Error(`${file.name} is over 20 MB.`);
  const ext0 = (file.name.match(/\.(png|jpe?g|webp|svg|gif)$/i)?.[1] || '').toLowerCase().replace('jpeg', 'jpg');
  if (!ext0) throw new Error('Pick a PNG, JPG, WebP or SVG picture.');
  const url0 = URL.createObjectURL(file);
  const img = new Image();
  img.src = url0;
  await img.decode().catch(() => {
    throw new Error(`Couldn't open ${file.name}.`);
  });
  let w = img.naturalWidth || 1000;
  let h = img.naturalHeight || 1000;
  let blob = file;
  let ext = ext0;
  if (ext !== 'svg' && Math.max(w, h) > 3840) {
    const k = 3840 / Math.max(w, h);
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.9));
    ext = 'webp';
  }
  return { blob, ext, w, h, url: ext === ext0 ? url0 : URL.createObjectURL(blob) };
}

export function ScenePanel({ gh, siteData, saved, notify, siteUrl = '/' }) {
  const startItems = () => clone(siteData.world?.items || {});
  const [items, setItems] = useState(startItems);
  const [uploads, setUploads] = useState({}); // site path → { blob, url } waiting for Save
  const [sel, setSel] = useState(null);
  const [drawn, setDrawn] = useState([]); // the pieces drawn in src/world
  const [busy, setBusy] = useState(false);
  const [showBg, setShowBg] = useState(false);
  const [addLayer, setAddLayer] = useState('5-ground');
  const stage = useRef();
  const nodes = useRef({});
  const drag = useRef(null);
  const dirty = Object.keys(uploads).length > 0 || JSON.stringify(clean(items)) !== JSON.stringify(clean(startItems()));
  const base = siteUrl.replace(/\/$/, '');
  const hrefOf = (path) => uploads[path]?.url || (/^https?:/.test(path) ? path : base + path);

  // build the preview from the art copy on this page
  useEffect(() => {
    const tpl = document.getElementById('world-art');
    if (!tpl) return;
    const svg = tpl.content.firstElementChild.cloneNode(true);
    svg.setAttribute('class', 'scene-svg');
    stage.current.replaceChildren(svg);
    const list = [];
    for (const g of svg.querySelectorAll('[data-piece]')) {
      const file = g.dataset.piece;
      nodes.current[file] = { wrap: g, placed: g.firstElementChild, orig: g.firstElementChild.innerHTML };
      list.push({ file, name: g.dataset.name, layer: g.parentNode.dataset.layer, bg: /^\d/.test(file.split('/').pop()) });
    }
    setDrawn(list);
  }, []);

  // pictures added in the editor, as pieces
  const added = addedPieces(items);
  const pieces = [...drawn, ...added.map((a) => ({ file: a.file, name: a.name, layer: a.layer, bg: false, added: true }))];
  const lead = leaders(pieces);
  const followers = (f) => pieces.filter((p) => lead[p.file] === f && p.file !== f);
  const layerIds = drawn.length ? [...new Set(drawn.map((p) => p.layer))] : Object.keys(LAYER_NAMES);

  // show every change in the preview straight away
  useEffect(() => {
    const svg = stage.current?.querySelector('svg');
    if (!svg) return;
    // make / remove the added pictures' nodes
    for (const [file, n] of Object.entries(nodes.current))
      if (n.added && !items[file]?.added) {
        n.wrap.remove();
        delete nodes.current[file];
      }
    for (const a of added) {
      if (nodes.current[a.file] && nodes.current[a.file].layer === a.layer) continue;
      nodes.current[a.file]?.wrap.remove();
      const wrap = document.createElementNS(SVGNS, 'g');
      wrap.dataset.piece = a.file;
      const placed = document.createElementNS(SVGNS, 'g');
      wrap.appendChild(placed);
      svg.querySelector(`[data-layer="${a.layer}"]`)?.appendChild(wrap);
      nodes.current[a.file] = { wrap, placed, orig: '', added: true, layer: a.layer };
    }
    for (const p of pieces) {
      const n = nodes.current[p.file];
      if (!n) continue;
      const own = items[p.file] || {};
      const it = items[lead[p.file]] || {};
      const body = own.image ? imageTag(own, hrefOf(own.image)) : n.orig;
      if (n.shown !== body) n.placed.innerHTML = n.shown = body;
      if (isMoved(it)) n.placed.setAttribute('transform', transformOf(it));
      else n.placed.removeAttribute('transform');
      n.wrap.classList.toggle('is-hidden', !!it.hidden);
      n.wrap.classList.toggle('is-sel', lead[p.file] === sel);
      n.wrap.classList.toggle('is-bg', p.bg && !showBg);
    }
  }, [items, uploads, sel, drawn, showBg]);

  // where a piece grows from when resized: the bottom middle of its drawing
  const boxOf = (file) => nodes.current[file].placed.getBBox();
  const originOf = (file) => {
    const b = boxOf(file);
    return { ox: Math.round(b.x + b.width / 2), oy: Math.round(b.y + b.height) };
  };
  const upd = (file, patch) => setItems((o) => ({ ...o, [file]: { ...o[file], ...patch } }));
  const setScale = (file, k) => upd(file, { scale: Math.round(k * 100) / 100, ...originOf(file) });

  const stash = (path, pic) => setUploads((u) => ({ ...u, [path]: { blob: pic.blob, url: pic.url } }));
  const pathFor = (name, ext) => `/world-uploads/${slugOf(name)}-${Date.now().toString(36)}.${ext}`;

  // swap a piece's drawing for your own picture, filling the same spot
  const replace = async (file, f) => {
    try {
      const pic = await prepareImage(f);
      const p = pieces.find((x) => x.file === file);
      const own = items[file] || {};
      const b = own.image ? { x: own.ix, y: own.iy, width: own.iw, height: own.ih } : boxOf(file);
      const path = pathFor(p.name, pic.ext);
      stash(path, pic);
      upd(file, { image: path, ix: Math.round(b.x), iy: Math.round(b.y), iw: Math.round(b.width), ih: Math.round(b.height), fit: p.bg ? 'cover' : 'contain' });
    } catch (e) {
      notify(e.message, 'bad');
    }
  };
  const useDrawing = (file) =>
    setItems((o) => {
      const { image, ix, iy, iw, ih, fit, ...rest } = o[file] || {};
      return { ...o, [file]: rest };
    });

  // a brand-new picture, dropped in the middle of the chosen layer
  const addPicture = async (f) => {
    try {
      const pic = await prepareImage(f);
      const name = slugOf(f.name.replace(/\.[^.]+$/, ''));
      let key = `added/${name}`;
      for (let n = 2; items[key] || pieces.some((p) => p.name === key.slice(6)); n++) key = `added/${name}-${n}`;
      const k = Math.min(1, 480 / pic.w, 360 / pic.h);
      const iw = Math.round(pic.w * k);
      const ih = Math.round(pic.h * k);
      const path = pathFor(name, pic.ext);
      stash(path, pic);
      upd(key, { added: true, name: key.slice(6), layer: addLayer, image: path, ix: 960 - (iw >> 1), iy: 700 - ih, iw, ih, fit: 'contain' });
      setSel(key);
    } catch (e) {
      notify(e.message, 'bad');
    }
  };
  const removeAdded = (file) => {
    setItems((o) => {
      const { [file]: _, ...rest } = o;
      return rest;
    });
    setSel(null);
  };
  const setAll = (hidden) =>
    setItems((o) => {
      const n = { ...o };
      for (const p of pieces) if (lead[p.file] === p.file) n[p.file] = { ...n[p.file], hidden };
      return n;
    });

  const onDown = (e) => {
    const g = e.target.closest('[data-piece]');
    if (!g || g.classList.contains('is-bg')) return;
    const file = lead[g.dataset.piece] || g.dataset.piece;
    setSel(file);
    const it = items[file] || {};
    const k = 1920 / stage.current.getBoundingClientRect().width;
    drag.current = { file, sx: e.clientX, sy: e.clientY, x: +it.x || 0, y: +it.y || 0, k };
    stage.current.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onMove = (e) => {
    const d = drag.current;
    if (d) upd(d.file, { x: Math.round(d.x + (e.clientX - d.sx) * d.k), y: Math.round(d.y + (e.clientY - d.sy) * d.k) });
  };
  const onUp = () => (drag.current = null);

  // arrow keys nudge the selected piece (shift = 10× further)
  useEffect(() => {
    const key = (e) => {
      if (!sel || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      const step = e.shiftKey ? 20 : 2;
      const m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!m) return;
      e.preventDefault();
      setItems((o) => {
        const it = o[sel] || {};
        return { ...o, [sel]: { ...it, x: (+it.x || 0) + m[0], y: (+it.y || 0) + m[1] } };
      });
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [sel]);

  const save = async () => {
    setBusy(true);
    try {
      const final = clean(items);
      const used = new Set(Object.values(final).map((it) => it.image).filter(Boolean));
      const changes = [];
      for (const [path, up] of Object.entries(uploads)) if (used.has(path)) changes.push({ path: `public${path}`, base64: await toBase64(up.blob) });
      changes.push(saveSiteJson({ ...siteData, world: { ...siteData.world, items: final } }));
      const sha = await gh.commit(changes, 'Update scene layout');
      setUploads({});
      await saved(sha, 'Scene saved!');
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  const it = (sel && items[sel]) || {};
  const selPiece = pieces.find((p) => p.file === sel);
  const groups = layerIds.map((l) => [l, pieces.filter((p) => p.layer === l)]);

  return (
    <section class="scene-panel">
      <h2>Scene layout</h2>
      <p class="muted">
        The whole picture is yours to change. Drag things to move them, or pick one from the list to resize it, hide it, or <strong>swap it for
        your own picture</strong> (sky, water and ground too). Add new pictures at the bottom. Arrow keys nudge the picked one (Shift for bigger
        steps). On a wide screen visitors see all of this; on a phone, the middle.
      </p>
      <div class="scene-stage" ref={stage} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
      <div class="row between">
        <label class="check">
          <input type="checkbox" checked={showBg} onChange={(e) => setShowBg(e.target.checked)} />
          Let me drag the backgrounds too (sky, ground, lake…)
        </label>
        <div class="row">
          <button class="btn tiny" onClick={() => setAll(true)}>
            Hide everything
          </button>
          <button class="btn tiny" onClick={() => setAll(false)}>
            Show everything
          </button>
        </div>
      </div>

      {selPiece ? (
        <fieldset class="scene-edit">
          <legend>{pretty(selPiece.name)}</legend>
          <div class="grid3">
            <label>
              Left / right <em>pixels</em>
              <input type="number" value={+it.x || 0} onInput={(e) => upd(sel, { x: +e.target.value || 0 })} />
            </label>
            <label>
              Up / down <em>pixels</em>
              <input type="number" value={+it.y || 0} onInput={(e) => upd(sel, { y: +e.target.value || 0 })} />
            </label>
            <label>
              Size <em>{Math.round((it.scale ?? 1) * 100)}%</em>
              <input type="range" min="0.1" max="4" step="0.05" value={it.scale ?? 1} onInput={(e) => setScale(sel, +e.target.value)} />
            </label>
          </div>
          {selPiece.added && (
            <div class="grid2">
              <label>
                Name <em>pick it in World & zones to put a hobby here</em>
                <input value={it.name || ''} onChange={(e) => upd(sel, { name: slugOf(e.target.value) })} />
              </label>
              <label>
                Layer
                <select value={it.layer} onChange={(e) => upd(sel, { layer: e.target.value })}>
                  {layerIds.map((l) => (
                    <option value={l}>{LAYER_NAMES[l] || l}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div class="row wrap">
            <label class="btn tiny file-btn">
              {it.image ? 'Swap for another picture…' : 'Swap for my own picture…'}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" hidden onChange={(e) => e.target.files[0] && replace(sel, e.target.files[0])} />
            </label>
            {it.image && !selPiece.added && (
              <button class="btn tiny" onClick={() => useDrawing(sel)}>
                Use the original drawing
              </button>
            )}
            <label class="check">
              <input type="checkbox" checked={!!it.hidden} onChange={(e) => upd(sel, { hidden: e.target.checked })} />
              Hide it on the site
            </label>
            {selPiece.added ? (
              <button class="btn tiny danger" onClick={() => removeAdded(sel)}>
                Delete this picture
              </button>
            ) : (
              <button class="btn tiny" onClick={() => setItems((o) => ({ ...o, [sel]: {} }))}>
                Reset to the original
              </button>
            )}
          </div>
          {it.image && (
            <label class="check">
              <input type="checkbox" checked={it.fit === 'cover'} onChange={(e) => upd(sel, { fit: e.target.checked ? 'cover' : 'contain' })} />
              Fill the whole spot (crop the edges) instead of fitting inside it
            </label>
          )}
          {followers(sel).length > 0 && <p class="muted">Moves with it: {followers(sel).map((f) => pretty(f.name)).join(', ')}.</p>}
        </fieldset>
      ) : (
        <p class="muted">Nothing picked yet: click something in the picture.</p>
      )}

      <div class="scene-list">
        {groups.map(([layer, ps]) => (
          <div>
            <strong>{LAYER_NAMES[layer] || layer}</strong>
            {ps
              .filter((p) => lead[p.file] === p.file)
              .map((p) => {
                const x = items[p.file] || {};
                return (
                  <button class={`scene-chip${sel === p.file ? ' on' : ''}${x.hidden ? ' off' : ''}`} onClick={() => setSel(p.file)}>
                    {pretty(p.name)}
                    {p.added && <small> · added</small>}
                    {x.image && !p.added && <small> · my picture</small>}
                    {isMoved(x) && <small> · moved</small>}
                    {x.hidden && <small> · hidden</small>}
                  </button>
                );
              })}
          </div>
        ))}
      </div>

      <fieldset>
        <legend>Add a new picture</legend>
        <p class="muted">PNG with a see-through background works best for objects. It lands in the middle; drag it where you want it.</p>
        <div class="row wrap">
          <label>
            Layer{' '}
            <select value={addLayer} onChange={(e) => setAddLayer(e.target.value)}>
              {layerIds.map((l) => (
                <option value={l}>{LAYER_NAMES[l] || l}</option>
              ))}
            </select>
          </label>
          <label class="btn file-btn">
            + Choose a picture…
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" hidden onChange={(e) => e.target.files[0] && addPicture(e.target.files[0])} />
          </label>
        </div>
      </fieldset>

      <SaveBar
        busy={busy}
        dirty={dirty}
        onSave={save}
        extra={
          dirty && (
            <button
              class="btn ghost"
              onClick={() => {
                setItems(startItems());
                setUploads({});
              }}
            >
              Undo changes
            </button>
          )
        }
      />
    </section>
  );
}

/** only keep pieces that are actually changed */
function clean(items) {
  const out = {};
  for (const [f, it] of Object.entries(items)) {
    if (!it) continue;
    const o = {};
    if (it.added) Object.assign(o, { added: true, name: it.name, layer: it.layer });
    if (it.image) Object.assign(o, { image: it.image, ix: it.ix, iy: it.iy, iw: it.iw, ih: it.ih, fit: it.fit || 'contain' });
    if (+it.x) o.x = +it.x;
    if (+it.y) o.y = +it.y;
    if ((+(it.scale ?? 1) || 1) !== 1) Object.assign(o, { scale: +it.scale, ox: it.ox, oy: it.oy });
    if (it.hidden) o.hidden = true;
    if (Object.keys(o).length) out[f] = o;
  }
  return out;
}
