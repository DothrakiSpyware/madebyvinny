import { useEffect, useMemo, useState } from 'preact/hooks';
import { toBase64 } from './github.js';
import { processPhoto, parseNote, buildNote, slugify } from './photos.js';

const ROOT = 'src/content/gallery';
const IMG = /\.(jpe?g|png|webp|avif|gif|heic|heif)$/i;
const WEB_IMG = /\.(jpe?g|png|webp|avif|gif)$/i;

/** Group repo files into stacks: { dir, cat, sub, folder, files: [{name, sha}] } */
export function listStacks(tree, categories) {
  const stacks = new Map();
  for (const [path, sha] of tree.files) {
    if (!path.startsWith(ROOT + '/')) continue;
    const parts = path.slice(ROOT.length + 1).split('/');
    const cat = categories.find((c) => c.slug === parts[0]);
    if (!cat || cat.type !== 'photos') continue;
    const depth = cat.subs.length ? 4 : 3;
    if (parts.length !== depth) continue;
    const name = parts.pop();
    const dir = `${ROOT}/${parts.join('/')}`;
    if (!stacks.has(dir)) stacks.set(dir, { dir, cat: parts[0], sub: cat.subs.length ? parts[1] : null, folder: parts.at(-1), files: [] });
    stacks.get(dir).files.push({ name, sha });
  }
  return [...stacks.values()].filter((s) => s.files.some((f) => IMG.test(f.name)));
}

export const stackDir = (cat, sub, folder) => [ROOT, cat, sub, folder].filter(Boolean).join('/');

export default function PhotosPanel(ctx) {
  const { tree, siteData } = ctx;
  const photoCats = siteData.categories.filter((c) => c.type === 'photos');
  const [cat, setCat] = useState(photoCats[0]?.slug);
  const [sub, setSub] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | stack

  const category = photoCats.find((c) => c.slug === cat) || photoCats[0];
  const all = useMemo(() => listStacks(tree, siteData.categories), [tree, siteData]);
  const shown = all.filter((s) => s.cat === category?.slug && (!sub || s.sub === sub)).sort((a, b) => b.folder.localeCompare(a.folder));

  if (editing)
    return (
      <StackEditor
        {...ctx}
        stack={editing === 'new' ? null : editing}
        allStacks={all}
        photoCats={photoCats}
        initialCat={category.slug}
        initialSub={sub || category.subs[0]?.slug || null}
        close={() => setEditing(null)}
      />
    );

  return (
    <section>
      <div class="row between">
        <h2>Photo stacks</h2>
        <button class="btn primary" onClick={() => setEditing('new')}>
          + New stack
        </button>
      </div>
      <div class="pills">
        {photoCats.map((c) => (
          <button
            class={c.slug === category?.slug ? 'on' : ''}
            onClick={() => {
              setCat(c.slug);
              setSub('');
            }}
          >
            {c.name}
          </button>
        ))}
      </div>
      {category?.subs.length > 0 && (
        <div class="pills small">
          <button class={!sub ? 'on' : ''} onClick={() => setSub('')}>
            All
          </button>
          {category.subs.map((s) => (
            <button class={sub === s.slug ? 'on' : ''} onClick={() => setSub(s.slug)}>
              {s.name}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <p class="empty">No stacks here yet. Hit “New stack” to upload some photos.</p>
      ) : (
        <div class="stack-grid">
          {shown.map((s) => (
            <StackTile key={s.dir} {...ctx} stack={s} category={category} onOpen={() => setEditing(s)} />
          ))}
        </div>
      )}
    </section>
  );
}

function StackTile({ gh, stack, category, onOpen }) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const noteFile = stack.files.find((f) => /^note\.(md|txt)$/.test(f.name));
      const sideFile = stack.files.find((f) => f.name === 'photos.json');
      const [note, side] = await Promise.all([
        noteFile ? gh.text(`${stack.dir}/${noteFile.name}`).catch(() => '') : '',
        sideFile ? gh.json(`${stack.dir}/photos.json`).catch(() => ({})) : {},
      ]);
      const imgs = sortPhotos(stack.files.filter((f) => IMG.test(f.name)), side.order);
      const cover = imgs[0];
      const url = cover ? await gh.blobUrl(cover.sha, !WEB_IMG.test(cover.name)).catch(() => null) : null;
      if (live) setInfo({ note: parseNote(note), count: imgs.length, url });
    })().catch(() => {});
    return () => (live = false);
  }, [stack]);

  const subName = category.subs.find((s) => s.slug === stack.sub)?.name;
  return (
    <button class="tile" onClick={onOpen}>
      <div class="tile-img">{info?.url ? <img src={info.url} alt="" /> : <span>{info ? 'No preview' : '…'}</span>}</div>
      <strong>{info?.note.title || prettify(stack.folder)}</strong>
      <small>
        {[subName, info?.note.date && fmt(info.note.date), info && `${info.count} photo${info.count === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
      </small>
    </button>
  );
}

const prettify = (s) =>
  s
    .replace(/\d{4}[-_.]\d{1,2}[-_.]\d{1,2}|\d{1,2}[-_.]\d{1,2}[-_.]\d{2,4}/g, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Untitled';
const fmt = (iso) => {
  const [y, m, d] = iso.split('-');
  return `${m}-${d}-${y}`;
};
function sortPhotos(files, order = []) {
  const rank = (n) => (order.includes(n) ? order.indexOf(n) : Infinity);
  return [...files].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/* ───────────────────────── Stack editor ───────────────────────── */

function StackEditor({ gh, stack, allStacks, photoCats, initialCat, initialSub, close, saved, notify }) {
  const [cat, setCat] = useState(stack?.cat ?? initialCat);
  const [sub, setSub] = useState(stack?.sub ?? initialSub);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState([]); // {name, sha?, url, blob?, meta, isNew}
  const [removed, setRemoved] = useState([]);
  const [sideMeta, setSideMeta] = useState({});
  const [facts, setFacts] = useState({});
  const [loading, setLoading] = useState(!!stack);
  const [busy, setBusy] = useState('');
  const [drag, setDrag] = useState(false);

  const category = photoCats.find((c) => c.slug === cat);

  useEffect(() => {
    if (!stack) return;
    (async () => {
      const noteFile = stack.files.find((f) => /^note\.(md|txt)$/.test(f.name));
      const hasSide = stack.files.some((f) => f.name === 'photos.json');
      const [note, side] = await Promise.all([
        noteFile ? gh.text(`${stack.dir}/${noteFile.name}`) : '',
        hasSide ? gh.json(`${stack.dir}/photos.json`).catch(() => ({})) : {},
      ]);
      const n = parseNote(note);
      setTitle(n.title);
      setDate(n.date);
      setBody(n.body);
      setSideMeta(side.photos || {});
      setFacts(side.facts || {});
      const imgs = sortPhotos(stack.files.filter((f) => IMG.test(f.name)), side.order);
      setPhotos(imgs.map((f) => ({ name: f.name, sha: f.sha, url: null, meta: side.photos?.[f.name] || {} })));
      setLoading(false);
      // thumbnails load in the background
      for (const f of imgs) {
        const url = await gh.blobUrl(f.sha, !WEB_IMG.test(f.name)).catch(() => null);
        if (!url) continue;
        setPhotos((ps) => ps.map((p) => (p.sha === f.sha ? { ...p, url } : p)));
      }
    })().catch((e) => notify(e.message, 'bad'));
  }, []);

  const addFiles = async (fileList) => {
    const files = [...fileList].filter((f) => f.type.startsWith('image/') || IMG.test(f.name));
    if (!files.length) return;
    for (let i = 0; i < files.length; i++) {
      setBusy(`Preparing photo ${i + 1} of ${files.length}…`);
      try {
        const p = await processPhoto(files[i]);
        setPhotos((ps) => {
          let name = p.name;
          const taken = new Set(ps.map((x) => x.name));
          for (let n = 2; taken.has(name); n++) name = p.name.replace(/\.jpg$/, `-${n}.jpg`);
          return [...ps, { ...p, name, isNew: true }];
        });
      } catch (e) {
        notify(`Couldn’t read ${files[i].name}: ${e.message}`, 'bad');
      }
    }
    setBusy('');
  };

  const move = (i, d) =>
    setPhotos((ps) => {
      const a = [...ps];
      const j = i + d;
      if (j < 0 || j >= a.length) return a;
      [a[i], a[j]] = [a[j], a[i]];
      return a;
    });
  const makeCover = (i) => setPhotos((ps) => [ps[i], ...ps.filter((_, k) => k !== i)]);
  const remove = (i) =>
    setPhotos((ps) => {
      const p = ps[i];
      if (p.sha) setRemoved((r) => [...r, p]);
      return ps.filter((_, k) => k !== i);
    });

  const save = async () => {
    if (!photos.length) return notify('Add at least one photo (or delete the stack).', 'bad');
    setBusy('Saving…');
    try {
      // Pick the folder: keep the existing name, or make one like "kayaking-2026-11-30".
      let folder = stack?.folder;
      if (!folder) {
        const firstTaken = photos.map((p) => p.meta?.taken).filter(Boolean).sort()[0];
        const d = date || (firstTaken ? firstTaken.slice(0, 10) : new Date().toISOString().slice(0, 10));
        const label = title || category.subs.find((s) => s.slug === sub)?.name || category.name;
        folder = `${slugify(label) || 'stack'}-${d}`;
      }
      let dir = stackDir(cat, category.subs.length ? sub : null, folder);
      if (dir !== stack?.dir) {
        const used = new Set(allStacks.map((s) => s.dir));
        for (let n = 2; used.has(dir); n++) dir = stackDir(cat, category.subs.length ? sub : null, `${folder}-${n}`);
      }
      const moved = stack && dir !== stack.dir;

      const changes = [];
      for (const p of photos) {
        if (p.isNew) changes.push({ path: `${dir}/${p.name}`, base64: await toBase64(p.blob) });
        else if (moved) changes.push({ path: `${dir}/${p.name}`, sha: p.sha }, { path: `${stack.dir}/${p.name}`, remove: true });
      }
      for (const p of removed) changes.push({ path: `${stack.dir}/${p.name}`, remove: true });

      const note = buildNote({ title, date, body });
      const oldNotes = stack?.files.filter((f) => /^note\.(md|txt)$/.test(f.name)) || [];
      for (const f of oldNotes) if (moved || !note || f.name !== 'note.md') changes.push({ path: `${stack.dir}/${f.name}`, remove: true });
      if (note) changes.push({ path: `${dir}/note.md`, text: note });

      const meta = {};
      for (const p of photos) {
        const m = p.isNew ? p.meta : { ...sideMeta[p.name], ...p.meta };
        if (m && Object.keys(m).length) meta[p.name] = m;
      }
      const keep = Object.fromEntries(Object.entries(facts).filter(([, v]) => String(v || '').trim()));
      changes.push({
        path: `${dir}/photos.json`,
        text: JSON.stringify({ order: photos.map((p) => p.name), photos: meta, facts: keep }, null, 2) + '\n',
      });
      if (moved && stack.files.some((f) => f.name === 'photos.json')) changes.push({ path: `${stack.dir}/photos.json`, remove: true });

      const sha = await gh.commit(changes, `${stack ? 'Update' : 'Add'} photo stack: ${title || folder}`, (d, n) =>
        setBusy(`Uploading photo ${d} of ${n}…`),
      );
      await saved(sha, 'Stack saved! It’ll be on the site in about a minute.');
      close();
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy('');
    }
  };

  const del = async () => {
    if (!confirm('Delete this whole stack and all its photos?')) return;
    setBusy('Deleting…');
    try {
      const sha = await gh.commit(
        stack.files.map((f) => ({ path: `${stack.dir}/${f.name}`, remove: true })),
        `Delete photo stack: ${title || stack.folder}`,
      );
      await saved(sha, 'Stack deleted.');
      close();
    } catch (e) {
      notify(e.message, 'bad');
      setBusy('');
    }
  };

  if (loading) return <p class="muted">Loading stack…</p>;

  return (
    <section class="stack-editor">
      <button class="link" onClick={close}>
        ← Back to stacks
      </button>
      <h2>{stack ? 'Edit stack' : 'New stack'}</h2>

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
        {category.subs.length > 0 && (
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
          Title <em>optional</em>
          <input value={title} onInput={(e) => setTitle(e.target.value)} placeholder="e.g. Kayaking" />
        </label>
        <label>
          Date <em>optional</em>
          <input type="date" value={date} onInput={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {(category.filters || []).length > 0 && (
        <div class="grid3">
          {category.filters.map((f) => (
            <label>
              {f.label} <em>optional</em>
              <input value={facts[f.key] || ''} onInput={(e) => setFacts((x) => ({ ...x, [f.key]: e.target.value }))} />
            </label>
          ))}
        </div>
      )}
      <label>
        Note <em>optional — write whatever you want. The first paragraph shows in the list.</em>
        <textarea rows={6} value={body} onInput={(e) => setBody(e.target.value)} placeholder="Where, who with, what happened…" />
      </label>

      <h3>Photos</h3>
      <label
        class={`drop ${drag ? 'over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        <input type="file" multiple accept="image/*,.heic,.heif" onChange={(e) => addFiles(e.target.files)} hidden />
        <strong>Tap to add photos</strong>
        <span>or drag them here · JPG, PNG and iPhone HEIC all work</span>
      </label>

      <div class="photo-grid">
        {photos.map((p, i) => (
          <div class="photo" key={p.name}>
            {p.url ? <img src={p.url} alt="" /> : <span class="ph-empty">…</span>}
            {i === 0 && <span class="cover-tag">Cover</span>}
            {p.meta?.lat != null && <span class="geo-tag">📍</span>}
            <div class="photo-tools">
              <button title="Move left" onClick={() => move(i, -1)}>
                ←
              </button>
              {i > 0 && (
                <button title="Make cover" onClick={() => makeCover(i)}>
                  ★
                </button>
              )}
              <button title="Move right" onClick={() => move(i, 1)}>
                →
              </button>
              <button title="Remove" class="danger" onClick={() => remove(i)}>
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>

      <div class="row between sticky-actions">
        {stack ? (
          <button class="btn danger" onClick={del} disabled={!!busy}>
            Delete stack
          </button>
        ) : (
          <span />
        )}
        <div class="row">
          {busy && <span class="muted">{busy}</span>}
          <button class="btn primary" onClick={save} disabled={!!busy}>
            {stack ? 'Save changes' : 'Publish stack'}
          </button>
        </div>
      </div>
    </section>
  );
}
