// "Unsorted": upload lots of photos at once (from the phone or the desktop), sort them into
// stacks later. Unsorted photos live in src/content/inbox/ in the repo and are NOT on the
// website until you move them into a stack.
//
//   src/content/inbox/<name>.jpg        the photos
//   src/content/inbox/inbox.json        when/where each was taken + its original file name
//   src/content/inbox/thumbs/<n>.json   small previews, one file per upload batch
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { toBase64 } from './github.js';
import { processPhoto, takenAt, buildNote, slugify } from './photos.js';
import { listStacks, stackDir } from './PhotosPanel.jsx';

export const INBOX = 'src/content/inbox';
const MANIFEST = `${INBOX}/inbox.json`;
const BATCH = 20; // photos per commit: progress is saved every batch
const IMG = /\.(jpe?g|png|webp|avif|gif|heic|heif)$/i;

export const inboxPhotos = (tree) =>
  [...tree.files].filter(([p]) => p.startsWith(`${INBOX}/`) && !p.slice(INBOX.length + 1).includes('/') && IMG.test(p)).map(([path, sha]) => ({ path, sha, name: path.split('/').pop() }));

const thumbCache = new Map(); // blob sha → { name: dataURL }
const sideCache = new Map(); // blob sha → photos.json

const baseOf = (n = '') => n.replace(/\.[^.]+$/, '').toLowerCase();
const keyOf = (orig, taken) => `${baseOf(orig)}|${taken || ''}`;
const stamp = (iso) => (iso ? iso.slice(0, 19).replace(/[-:]/g, '').replace('T', '-') : 'no-date');
const localDay = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayLabel = (day) =>
  day ? new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'No date';
const prettify = (s) =>
  s
    .replace(/\d{4}[-_.]\d{1,2}[-_.]\d{1,2}|\d{1,2}[-_.]\d{1,2}[-_.]\d{2,4}/g, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Untitled';

async function latestManifest(gh) {
  try {
    return await gh.json(MANIFEST);
  } catch {
    return { photos: {} };
  }
}

export default function InboxPanel(ctx) {
  const { gh, tree, siteData, refresh, saved, notify } = ctx;
  const files = useMemo(() => inboxPhotos(tree), [tree]);
  const [manifest, setManifest] = useState({ photos: {} });
  const [thumbs, setThumbs] = useState({}); // name → dataURL
  const [thumbFiles, setThumbFiles] = useState({}); // path → [names]
  const [sel, setSel] = useState(() => new Set());
  const [order, setOrder] = useState('new');
  const [up, setUp] = useState(null); // upload progress
  const [mover, setMover] = useState(false);
  const [busy, setBusy] = useState('');
  const [drag, setDrag] = useState(false);
  const last = useRef(null);

  // load the manifest and previews whenever the repo changes
  useEffect(() => {
    let live = true;
    (async () => {
      const shaOf = tree.files.get(MANIFEST);
      const m = shaOf ? await gh.json(MANIFEST).catch(() => ({ photos: {} })) : { photos: {} };
      if (live) setManifest({ photos: {}, ...m });
      const tf = [...tree.files].filter(([p]) => p.startsWith(`${INBOX}/thumbs/`) && p.endsWith('.json'));
      const all = {};
      const byFile = {};
      await Promise.all(
        tf.map(async ([p, sha]) => {
          if (!thumbCache.has(sha)) thumbCache.set(sha, gh.json(p).catch(() => ({})));
          const t = await thumbCache.get(sha);
          Object.assign(all, t);
          byFile[p] = Object.keys(t);
        }),
      );
      if (live) {
        setThumbs(all);
        setThumbFiles(byFile);
      }
    })().catch((e) => notify(e.message, 'bad'));
    return () => (live = false);
  }, [tree]);

  // drop selections of photos that are gone
  useEffect(() => setSel((s) => new Set([...s].filter((n) => files.some((f) => f.name === n)))), [files]);

  const items = useMemo(() => {
    const list = files.map((f) => ({ ...f, meta: manifest.photos?.[f.name] || {} }));
    list.sort((a, b) => {
      const ta = a.meta.taken || '';
      const tb = b.meta.taken || '';
      if (!ta !== !tb) return ta ? -1 : 1;
      return (order === 'new' ? tb.localeCompare(ta) : ta.localeCompare(tb)) || a.name.localeCompare(b.name);
    });
    return list;
  }, [files, manifest, order]);
  const days = useMemo(() => {
    const g = [];
    for (const it of items) {
      const d = localDay(it.meta.taken);
      if (g.at(-1)?.day !== d) g.push({ day: d, items: [] });
      g.at(-1).items.push(it);
    }
    return g;
  }, [items]);

  /* ───── upload ───── */
  const upload = async (fileList) => {
    const picked = [...fileList].filter((f) => f.type.startsWith('image/') || IMG.test(f.name));
    if (!picked.length || up?.running) return;
    let lock = null;
    try {
      lock = await navigator.wakeLock?.request('screen'); // keep the phone awake while uploading
    } catch {}
    const st = { running: true, total: picked.length, done: 0, skipped: 0, failed: 0, msg: 'Checking what’s already uploaded…' };
    const show = (x) => setUp({ ...st, ...x });
    show();
    try {
      // what's already here (in Unsorted or in any stack), so picking the same photos again is harmless
      const known = new Set();
      const m0 = await latestManifest(gh);
      for (const p of Object.values(m0.photos || {})) known.add(keyOf(p.orig, p.taken));
      const sides = [...tree.files].filter(([p]) => p.startsWith('src/content/gallery/') && p.endsWith('/photos.json'));
      await Promise.all(
        sides.map(async ([p, sha]) => {
          if (!sideCache.has(sha)) sideCache.set(sha, gh.json(p).catch(() => ({})));
          for (const m of Object.values((await sideCache.get(sha)).photos || {})) if (m.orig) known.add(keyOf(m.orig, m.taken));
        }),
      );
      const taken = new Set(files.map((f) => f.name));

      let batch = [];
      const flush = async () => {
        if (!batch.length) return;
        const id = `${Date.now()}`;
        const latest = await latestManifest(gh);
        const photos = { ...(latest.photos || {}) };
        for (const b of batch) photos[b.name] = { ...b.meta, added: new Date().toISOString().slice(0, 10) };
        const changes = [];
        for (const b of batch) changes.push({ path: `${INBOX}/${b.name}`, base64: await toBase64(b.blob) });
        changes.push({ path: `${INBOX}/thumbs/${id}.json`, text: JSON.stringify(Object.fromEntries(batch.map((b) => [b.name, b.thumb]))) + '\n' });
        changes.push({ path: MANIFEST, text: JSON.stringify({ photos }, null, 1) + '\n' });
        const before = st.done;
        await gh.commit(
          changes,
          `Unsorted: add ${batch.length} photo${batch.length === 1 ? '' : 's'}`,
          (d, n, wait) => show({ done: before + d, msg: wait || `Uploading… (saved every ${BATCH} photos)` }),
          { paced: true },
        );
        st.done = before + batch.length;
        for (const b of batch) known.add(keyOf(b.meta.orig, b.meta.taken));
        batch = [];
        await refresh(); // the new photos show up in the grid as each batch lands
      };

      for (let i = 0; i < picked.length; i++) {
        const f = picked[i];
        show({ msg: `Preparing photo ${i + 1} of ${picked.length}…` });
        const t = await takenAt(f);
        if (known.has(keyOf(f.name, t))) {
          st.skipped++;
          st.total--;
          continue;
        }
        try {
          const p = await processPhoto(f, { maxEdge: 2000, quality: 0.82, thumb: true });
          let name = `${stamp(p.meta.taken)}-${p.name}`;
          for (let n = 2; taken.has(name); n++) name = `${stamp(p.meta.taken)}-${p.name.replace(/\.jpg$/, `-${n}.jpg`)}`;
          taken.add(name);
          known.add(keyOf(f.name, t));
          batch.push({ ...p, name });
        } catch (e) {
          st.failed++;
          st.total--;
          notify(`Couldn’t read ${f.name}: ${e.message}`, 'bad');
        }
        if (batch.length >= BATCH) await flush();
      }
      await flush();
      st.running = false;
      show({ msg: 'Done!' });
      notify(`Uploaded ${st.done} photo${st.done === 1 ? '' : 's'}${st.skipped ? ` · skipped ${st.skipped} already uploaded` : ''}.`);
    } catch (e) {
      st.running = false;
      show({ error: `${e.message} Everything up to here is saved: pick the same photos again and the ones already uploaded are skipped.` });
    } finally {
      lock?.release?.().catch(() => {});
    }
  };

  /* ───── selecting ───── */
  const flat = items.map((i) => i.name);
  const toggle = (name, e) => {
    setSel((s) => {
      const n = new Set(s);
      if (e?.shiftKey && last.current != null) {
        const [a, b] = [flat.indexOf(last.current), flat.indexOf(name)].sort((x, y) => x - y);
        const on = !s.has(name);
        for (const x of flat.slice(a, b + 1)) on ? n.add(x) : n.delete(x);
      } else n.has(name) ? n.delete(name) : n.add(name);
      return n;
    });
    last.current = name;
  };
  const setMany = (names, on) =>
    setSel((s) => {
      const n = new Set(s);
      for (const x of names) on ? n.add(x) : n.delete(x);
      return n;
    });

  /* ───── moving / deleting ───── */
  const removalChanges = async (names) => {
    const latest = await latestManifest(gh);
    const photos = { ...(latest.photos || {}) };
    for (const n of names) delete photos[n];
    const changes = names.map((n) => ({ path: `${INBOX}/${n}`, remove: true }));
    changes.push({ path: MANIFEST, text: JSON.stringify({ photos }, null, 1) + '\n' });
    const gone = new Set(names);
    const left = new Set(files.map((f) => f.name).filter((n) => !gone.has(n)));
    for (const [p, list] of Object.entries(thumbFiles)) if (!list.some((n) => left.has(n))) changes.push({ path: p, remove: true });
    return changes;
  };

  const del = async () => {
    const names = [...sel];
    if (!confirm(`Delete ${names.length} photo${names.length === 1 ? '' : 's'} from Unsorted? This can’t be undone from the editor.`)) return;
    setBusy('Deleting…');
    try {
      await gh.commit(await removalChanges(names), `Unsorted: delete ${names.length} photo${names.length === 1 ? '' : 's'}`);
      setSel(new Set());
      await refresh();
      notify('Deleted.');
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy('');
    }
  };

  const move = async ({ dest, isNew, cat, sub, title, date, label }) => {
    const names = items.filter((i) => sel.has(i.name)).map((i) => i.name);
    const chosen = items.filter((i) => sel.has(i.name)).sort((a, b) => (a.meta.taken || '').localeCompare(b.meta.taken || '') || a.name.localeCompare(b.name));
    setBusy(`Moving ${names.length} photo${names.length === 1 ? '' : 's'}…`);
    try {
      let dir = dest?.dir;
      let side = { order: [], photos: {}, facts: {} };
      let existing = [];
      if (isNew) {
        const category = siteData.categories.find((c) => c.slug === cat);
        const folder = `${slugify(title || category.subs.find((s) => s.slug === sub)?.name || category.name) || 'stack'}-${date || localDay(chosen[0]?.meta.taken) || new Date().toISOString().slice(0, 10)}`;
        const used = new Set(listStacks(tree, siteData.categories).map((s) => s.dir));
        dir = stackDir(cat, category.subs.length ? sub : null, folder);
        for (let n = 2; used.has(dir); n++) dir = stackDir(cat, category.subs.length ? sub : null, `${folder}-${n}`);
      } else {
        existing = dest.files.map((f) => f.name);
        if (existing.includes('photos.json')) side = { ...side, ...(await gh.json(`${dir}/photos.json`).catch(() => ({}))) };
        if (!side.order?.length) side.order = existing.filter((n) => IMG.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      }
      const changes = [];
      const taken = new Set(existing);
      const order = [...(side.order || [])];
      const photos = { ...(side.photos || {}) };
      for (const it of chosen) {
        let n = it.name;
        for (let k = 2; taken.has(n); k++) n = it.name.replace(/(\.[^.]+)$/, `-${k}$1`);
        taken.add(n);
        changes.push({ path: `${dir}/${n}`, sha: it.sha });
        order.push(n);
        const { added, ...m } = it.meta;
        if (Object.keys(m).length) photos[n] = m;
      }
      changes.push({ path: `${dir}/photos.json`, text: JSON.stringify({ ...side, order, photos, facts: side.facts || {} }, null, 2) + '\n' });
      if (isNew) {
        const note = buildNote({ title: title || '', date: date || '', body: '' });
        if (note) changes.push({ path: `${dir}/note.md`, text: note });
      }
      changes.push(...(await removalChanges(names)));
      const sha = await gh.commit(changes, `Move ${names.length} photo${names.length === 1 ? '' : 's'} into ${label || dir.split('/').pop()}`);
      setSel(new Set());
      setMover(false);
      await saved(sha, `Moved ${names.length} photo${names.length === 1 ? '' : 's'} into “${label || prettify(dir.split('/').pop())}”. Open it under Photo stacks to add a note or reorder.`);
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy('');
    }
  };

  return (
    <section class="inbox">
      <div class="row between">
        <h2>Unsorted photos</h2>
        <span class="muted">{files.length} waiting</span>
      </div>
      <p class="muted">
        Upload as many as you like, then sort them into stacks whenever you want (the desktop is easiest). Unsorted photos aren’t on the
        site until you move them into a stack.
      </p>

      <label
        class={`drop ${drag ? 'over' : ''} ${up?.running ? 'disabled' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          upload(e.dataTransfer.files);
        }}
      >
        <input type="file" multiple accept="image/*,.heic,.heif" onChange={(e) => (upload(e.target.files), (e.target.value = ''))} hidden disabled={up?.running} />
        <strong>{up?.running ? 'Uploading…' : 'Tap to add photos'}</strong>
        <span>or drag a whole folder of them here · picking the same photos twice is fine, repeats are skipped</span>
      </label>

      {up && (
        <div class={`upload-status ${up.error ? 'bad' : up.running ? '' : 'good'}`}>
          <div class="bar">
            <i style={{ width: `${up.total ? Math.round((100 * up.done) / up.total) : 100}%` }} />
          </div>
          <strong>
            {!up.running && !up.total && up.skipped ? `All ${up.skipped} were already uploaded` : `${up.done} of ${up.total} uploaded`}
            {up.skipped && up.total ? ` · ${up.skipped} already there` : ''}
            {up.failed ? ` · ${up.failed} couldn’t be read` : ''}
          </strong>
          <span>{up.error || up.msg}</span>
          {up.running && <small>Keep this page open. If it gets interrupted, everything finished so far is saved.</small>}
          {!up.running && (
            <button class="link" onClick={() => setUp(null)}>
              Dismiss
            </button>
          )}
        </div>
      )}

      {files.length > 0 && (
        <div class="row between inbox-tools">
          <div class="row">
            <button class="btn ghost small" onClick={() => setMany(flat, sel.size !== flat.length)}>
              {sel.size === flat.length ? 'Select none' : 'Select all'}
            </button>
            <select value={order} onChange={(e) => setOrder(e.target.value)}>
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
            </select>
          </div>
          <span class="muted hint-desktop">Tip: click one photo, then shift-click another to select everything between.</span>
        </div>
      )}

      {days.map((g) => {
        const names = g.items.map((i) => i.name);
        const all = names.every((n) => sel.has(n));
        return (
          <div class="inbox-day" key={g.day}>
            <div class="day-head">
              <strong>{dayLabel(g.day)}</strong>
              <span class="muted">{g.items.length}</span>
              <button class="link" onClick={() => setMany(names, !all)}>
                {all ? 'Unselect day' : 'Select day'}
              </button>
            </div>
            <div class="inbox-grid">
              {g.items.map((it) => (
                <button type="button" class={`ib ${sel.has(it.name) ? 'on' : ''}`} onClick={(e) => toggle(it.name, e)} title={it.meta.orig || it.name}>
                  <Thumb gh={gh} it={it} src={thumbs[it.name]} />
                  <span class="tick" aria-hidden="true">✓</span>
                  {it.meta.lat != null && <span class="geo-tag">📍</span>}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {!files.length && !up && <p class="empty">Nothing waiting. Add photos above and they’ll show up here, grouped by the day they were taken.</p>}

      {sel.size > 0 && (
        <div class="sel-bar">
          <strong>{sel.size} selected</strong>
          <div class="row">
            <button class="btn ghost" onClick={() => setSel(new Set())} disabled={!!busy}>
              Clear
            </button>
            <button class="btn danger" onClick={del} disabled={!!busy}>
              Delete
            </button>
            <button class="btn primary" onClick={() => setMover(true)} disabled={!!busy}>
              Move to a stack…
            </button>
          </div>
          {busy && <span class="muted">{busy}</span>}
        </div>
      )}

      {mover && (
        <MoveDialog
          {...ctx}
          count={sel.size}
          firstDay={localDay(items.filter((i) => sel.has(i.name)).map((i) => i.meta.taken).filter(Boolean).sort()[0])}
          busy={busy}
          onCancel={() => setMover(false)}
          onMove={move}
        />
      )}
    </section>
  );
}

/** Preview: the small one saved at upload time, or (for photos added another way) the photo itself */
function Thumb({ gh, it, src }) {
  const ref = useRef();
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (src || url) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      gh.blobUrl(it.sha, /\.hei[cf]$/i.test(it.name)).then(setUrl, () => {});
    });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [src, url]);
  return src || url ? <img src={src || url} alt="" loading="lazy" /> : <span ref={ref} class="ph-empty" />;
}

function MoveDialog({ tree, siteData, count, firstDay, busy, onCancel, onMove }) {
  const photoCats = siteData.categories.filter((c) => c.type === 'photos');
  const stacks = useMemo(() => listStacks(tree, siteData.categories).sort((a, b) => b.folder.localeCompare(a.folder)), [tree]);
  const [mode, setMode] = useState('new');
  const [cat, setCat] = useState(photoCats[0]?.slug);
  const category = photoCats.find((c) => c.slug === cat);
  const [sub, setSub] = useState(category?.subs[0]?.slug || null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(firstDay || '');
  const [dest, setDest] = useState('');
  const subName = (s) => photoCats.find((c) => c.slug === s.cat)?.subs.find((x) => x.slug === s.sub)?.name;

  const go = (e) => {
    e.preventDefault();
    if (mode === 'new') onMove({ isNew: true, cat, sub, title, date, label: title });
    else {
      const s = stacks.find((x) => x.dir === dest);
      if (s) onMove({ isNew: false, dest: s, label: prettify(s.folder) });
    }
  };

  return (
    <div class="modal-back" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <form class="modal" onSubmit={go}>
        <h3>
          Move {count} photo{count === 1 ? '' : 's'}
        </h3>
        <div class="pills small">
          <button type="button" class={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>
            New stack
          </button>
          <button type="button" class={mode === 'add' ? 'on' : ''} onClick={() => setMode('add')} disabled={!stacks.length}>
            Add to an existing stack
          </button>
        </div>
        {mode === 'new' ? (
          <>
            <div class="grid2">
              <label>
                Hobby
                <select
                  value={cat}
                  onChange={(e) => {
                    const c = photoCats.find((x) => x.slug === e.target.value);
                    setCat(c.slug);
                    setSub(c.subs[0]?.slug || null);
                  }}
                >
                  {photoCats.map((c) => (
                    <option value={c.slug}>{c.name}</option>
                  ))}
                </select>
              </label>
              {category?.subs.length > 0 && (
                <label>
                  Tab
                  <select value={sub} onChange={(e) => setSub(e.target.value)}>
                    {category.subs.map((s) => (
                      <option value={s.slug}>{s.name}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div class="grid2">
              <label>
                Title
                <input value={title} onInput={(e) => setTitle(e.target.value)} placeholder="e.g. Mt. Washington" autoFocus />
              </label>
              <label>
                Date
                <input type="date" value={date} onInput={(e) => setDate(e.target.value)} />
              </label>
            </div>
          </>
        ) : (
          <label>
            Stack
            <select value={dest} onChange={(e) => setDest(e.target.value)} required>
              <option value="">Pick one…</option>
              {photoCats.map((c) => (
                <optgroup label={c.name}>
                  {stacks
                    .filter((s) => s.cat === c.slug)
                    .map((s) => (
                      <option value={s.dir}>
                        {prettify(s.folder)}
                        {subName(s) ? ` · ${subName(s)}` : ''} · {s.files.filter((f) => IMG.test(f.name)).length} photos
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <small class="muted">New photos go after the ones already there, oldest first. Handy for adding stages to a painting.</small>
          </label>
        )}
        <div class="row between">
          <button type="button" class="btn ghost" onClick={onCancel} disabled={!!busy}>
            Cancel
          </button>
          <button class="btn primary" disabled={!!busy}>
            {busy || (mode === 'new' ? 'Create stack' : 'Add photos')}
          </button>
        </div>
      </form>
    </div>
  );
}
