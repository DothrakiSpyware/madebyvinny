// The front screen (the world view) in the editor:
//  • FrontPagePanel: every word on it, and the opening present
//  • ScenePanel: a live preview of the world where you drag, resize and hide each piece
// Both save into src/data/site.json; the site rebuilds in about a minute.
import { useEffect, useRef, useState } from 'preact/hooks';
import { SCREEN_DEFAULTS, withDefaults } from '../data/screen.js';
import { leaders, transformOf, isMoved } from '../lib/placement.js';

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

const pretty = (n) => n.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
const LAYER_NAMES = { '1-sky': 'Sky', '2-far': 'Far away', '3-mountains': 'Mountains', '4-water': 'Water', '5-ground': 'Ground', '6-lights': 'Lights' };

export function ScenePanel({ gh, siteData, saved, notify }) {
  const startItems = () => clone(siteData.world?.items || {});
  const [items, setItems] = useState(startItems);
  const [sel, setSel] = useState(null);
  const [pieces, setPieces] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showBg, setShowBg] = useState(false);
  const stage = useRef();
  const nodes = useRef({});
  const drag = useRef(null);
  const dirty = JSON.stringify(clean(items)) !== JSON.stringify(clean(startItems()));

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
      nodes.current[file] = { wrap: g, placed: g.firstElementChild };
      list.push({ file, name: g.dataset.name, layer: g.parentNode.dataset.layer, bg: /^\d/.test(file.split('/').pop()) });
    }
    setPieces(list);
  }, []);

  const lead = leaders(pieces);
  const followers = (f) => pieces.filter((p) => lead[p.file] === f && p.file !== f);

  // show every change in the preview straight away
  useEffect(() => {
    for (const p of pieces) {
      const n = nodes.current[p.file];
      const it = items[lead[p.file]] || {};
      if (isMoved(it)) n.placed.setAttribute('transform', transformOf(it));
      else n.placed.removeAttribute('transform');
      n.wrap.classList.toggle('is-hidden', !!it.hidden);
      n.wrap.classList.toggle('is-sel', lead[p.file] === sel);
      n.wrap.classList.toggle('is-bg', p.bg && !showBg);
    }
  }, [items, sel, pieces, showBg]);

  // where a piece grows from when resized: the bottom middle of its drawing
  const originOf = (file) => {
    const b = nodes.current[file].placed.getBBox();
    return { ox: Math.round(b.x + b.width / 2), oy: Math.round(b.y + b.height) };
  };
  const upd = (file, patch) => setItems((o) => ({ ...o, [file]: { ...o[file], ...patch } }));
  const setScale = (file, k) => upd(file, { scale: Math.round(k * 100) / 100, ...originOf(file) });

  const onDown = (e) => {
    const g = e.target.closest('[data-piece]');
    if (!g || g.classList.contains('is-bg')) return;
    const file = lead[g.dataset.piece];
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
      const sha = await gh.commit([saveSiteJson({ ...siteData, world: { ...siteData.world, items: clean(items) } })], 'Update scene layout');
      await saved(sha, 'Scene saved!');
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  const it = (sel && items[sel]) || {};
  const selPiece = pieces.find((p) => p.file === sel);
  const groups = Object.entries(Object.groupBy ? Object.groupBy(pieces, (p) => p.layer) : groupBy(pieces, (p) => p.layer));

  return (
    <section class="scene-panel">
      <h2>Scene layout</h2>
      <p class="muted">
        Drag things in the picture to move them, or pick one from the list. Arrow keys nudge the picked one (hold Shift for bigger steps). Glows,
        like the radio's dial, move with their object. The picture is the whole world; on a wide screen visitors see all of it, on a phone the
        middle.
      </p>
      <div
        class="scene-stage"
        ref={stage}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <label class="check">
        <input type="checkbox" checked={showBg} onChange={(e) => setShowBg(e.target.checked)} />
        Let me drag the backgrounds too (sky, ground, lake…)
      </label>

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
              <input type="range" min="0.25" max="3" step="0.05" value={it.scale ?? 1} onInput={(e) => setScale(sel, +e.target.value)} />
            </label>
          </div>
          <div class="row">
            <label class="check">
              <input type="checkbox" checked={!!it.hidden} onChange={(e) => upd(sel, { hidden: e.target.checked })} />
              Hide it on the site
            </label>
            <button class="btn tiny" onClick={() => setItems((o) => ({ ...o, [sel]: {} }))}>
              Put it back where it was drawn
            </button>
          </div>
          {followers(sel).length > 0 && <p class="muted">Moves with it: {followers(sel).map((f) => pretty(f.name)).join(', ')}.</p>}
        </fieldset>
      ) : (
        <p class="muted">Nothing picked yet.</p>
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
                    {isMoved(x) && <small> · moved</small>}
                    {x.hidden && <small> · hidden</small>}
                  </button>
                );
              })}
          </div>
        ))}
      </div>
      <SaveBar
        busy={busy}
        dirty={dirty}
        onSave={save}
        extra={
          dirty && (
            <button class="btn ghost" onClick={() => setItems(startItems())}>
              Undo changes
            </button>
          )
        }
      />
    </section>
  );
}

function groupBy(list, fn) {
  const o = {};
  for (const x of list) (o[fn(x)] ||= []).push(x);
  return o;
}

/** only keep pieces that are actually changed */
function clean(items) {
  const out = {};
  for (const [f, it] of Object.entries(items)) {
    if (!it || (!isMoved(it) && !it.hidden)) continue;
    const o = {};
    if (+it.x) o.x = +it.x;
    if (+it.y) o.y = +it.y;
    if ((+(it.scale ?? 1) || 1) !== 1) Object.assign(o, { scale: +it.scale, ox: it.ox, oy: it.oy });
    if (it.hidden) o.hidden = true;
    out[f] = o;
  }
  return out;
}
