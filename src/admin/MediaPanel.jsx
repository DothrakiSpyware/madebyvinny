import { useEffect, useState } from 'preact/hooks';

const MEDIA_JSON = 'src/data/media.json';
const STATUSES = ['', 'Favorite', 'In progress', 'Up next', 'To read', 'Read'];
const blank = () => ({ title: '', by: '', rating: '', date: '', status: '', note: '', link: '', tracks: [] });
const num = (v) => (v === '' || v == null ? '' : Math.max(0, Math.min(10, Number(v))));

export default function MediaPanel({ gh, siteData, saved, notify }) {
  const subs = siteData.categories.filter((c) => c.type === 'media').flatMap((c) => c.subs);
  const [orig, setOrig] = useState(null);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState(subs[0]?.slug);
  const [open, setOpen] = useState(null); // index being edited
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    gh.json(MEDIA_JSON)
      .catch(() => ({}))
      .then((d) => {
        setOrig(d);
        setData(JSON.parse(JSON.stringify(d)));
      });
  }, []);

  const linked = siteData.site.mediaSheet;
  if (linked) return <SheetLink {...{ gh, siteData, saved, notify }} />;
  if (!subs.length) return <p class="muted">No ratings-list hobby exists. Add one under “Hobbies & tabs”.</p>;
  if (!data) return <p class="muted">Loading…</p>;

  const items = data[tab] || [];
  const setItems = (fn) => setData((d) => ({ ...d, [tab]: fn(d[tab] || []) }));
  const upd = (i, k, v) => setItems((a) => a.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  const move = (i, d) => {
    setItems((a) => {
      const b = [...a];
      if (i + d < 0 || i + d >= b.length) return b;
      [b[i], b[i + d]] = [b[i + d], b[i]];
      return b;
    });
    setOpen((o) => (o === i ? i + d : o));
  };
  const dirty = JSON.stringify(data) !== JSON.stringify(orig);
  const needle = q.trim().toLowerCase();
  const visible = items.map((it, i) => [it, i]).filter(([it]) => !needle || `${it.title} ${it.by}`.toLowerCase().includes(needle));

  const save = async () => {
    setBusy(true);
    try {
      // drop empty fields so the file stays tidy
      const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)));
      const clean = {};
      for (const [k, list] of Object.entries(data))
        clean[k] = list
          .filter((it) => it.title?.trim())
          .map((it) => tidy({ ...it, tracks: (it.tracks || []).filter((t) => t.name?.trim()).map(tidy) }));
      const sha = await gh.commit([{ path: MEDIA_JSON, text: JSON.stringify(clean, null, 2) + '\n' }], 'Update media ratings');
      setOrig(clean);
      setData(JSON.parse(JSON.stringify(clean)));
      await saved(sha, 'Ratings saved!');
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <SheetLink {...{ gh, siteData, saved, notify }} />
      <div class="row between">
        <h2>Media ratings</h2>
        <button
          class="btn primary"
          onClick={() => {
            setItems((a) => [blank(), ...a]);
            setOpen(0);
            setQ('');
          }}
        >
          + Add
        </button>
      </div>
      <div class="pills">
        {subs.map((s) => (
          <button
            class={tab === s.slug ? 'on' : ''}
            onClick={() => {
              setTab(s.slug);
              setOpen(null);
            }}
          >
            {s.name} <small>{(data[s.slug] || []).length}</small>
          </button>
        ))}
      </div>
      {items.length > 6 && <input class="search" placeholder="Search title or artist…" value={q} onInput={(e) => setQ(e.target.value)} />}
      {items.length === 0 && <p class="empty">Nothing here yet.</p>}

      {visible.map(([it, i]) =>
        open !== i ? (
          <button class="media-row" onClick={() => setOpen(i)}>
            <span>
              <strong>{it.title || 'Untitled'}</strong>
              {it.by && <small> — {it.by}</small>}
            </span>
            <span class="media-meta">
              {it.status && <em>{it.status}</em>}
              {it.tracks?.length > 0 && <small>{it.tracks.length} tracks</small>}
              <b>{it.rating !== '' && it.rating != null ? `${it.rating}/10` : '—'}</b>
            </span>
          </button>
        ) : (
          <div class="card-edit">
            <div class="grid3">
              <label class="span2">
                Title
                <input value={it.title || ''} onInput={(e) => upd(i, 'title', e.target.value)} autoFocus={!it.title} />
              </label>
              <label>
                Score <em>out of 10</em>
                <input type="number" min="0" max="10" step="0.1" value={it.rating ?? ''} onInput={(e) => upd(i, 'rating', num(e.target.value))} />
              </label>
              <label>
                By <em>artist / author / director</em>
                <input value={it.by || ''} onInput={(e) => upd(i, 'by', e.target.value)} />
              </label>
              <label>
                Date <em>optional</em>
                <input type="date" value={toIso(it.date)} onInput={(e) => upd(i, 'date', e.target.value)} />
              </label>
              <label>
                Label <em>optional</em>
                <select value={it.status || ''} onChange={(e) => upd(i, 'status', e.target.value)}>
                  {STATUSES.map((s) => (
                    <option value={s}>{s || '—'}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Note
              <textarea rows={2} value={it.note || ''} onInput={(e) => upd(i, 'note', e.target.value)} />
            </label>
            <label>
              Link <em>optional</em>
              <input value={it.link || ''} placeholder="https://…" onInput={(e) => upd(i, 'link', e.target.value)} />
            </label>
            <Tracks tracks={it.tracks || []} onChange={(t) => upd(i, 'tracks', t)} />
            <div class="row between">
              <div class="row">
                <button class="btn tiny" onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button class="btn tiny" onClick={() => move(i, 1)}>
                  ↓
                </button>
                <button
                  class="btn tiny danger"
                  onClick={() => {
                    if (confirm(`Remove “${it.title || 'this'}”?`)) {
                      setItems((a) => a.filter((_, j) => j !== i));
                      setOpen(null);
                    }
                  }}
                >
                  Remove
                </button>
              </div>
              <button class="btn tiny" onClick={() => setOpen(null)}>
                Done
              </button>
            </div>
          </div>
        ),
      )}

      <div class="row between sticky-actions">
        <span class="muted">{dirty ? 'You have unsaved changes.' : ''}</span>
        <button class="btn primary" onClick={save} disabled={busy || !dirty}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </section>
  );
}

function Tracks({ tracks, onChange }) {
  const [show, setShow] = useState(false);
  const set = (k, key, v) => onChange(tracks.map((t, j) => (j === k ? { ...t, [key]: v } : t)));
  return (
    <div class="tracks-edit">
      <button class="link" onClick={() => setShow(!show)}>
        {show ? 'Hide' : 'Show'} track-by-track ratings ({tracks.length})
      </button>
      {show && (
        <>
          {tracks.map((t, k) => (
            <div class="track-row">
              <span class="muted">{k + 1}</span>
              <input value={t.name || ''} placeholder="Song" onInput={(e) => set(k, 'name', e.target.value)} />
              <input
                type="number"
                min="0"
                max="10"
                step="0.1"
                placeholder="/10"
                value={t.rating ?? ''}
                onInput={(e) => set(k, 'rating', num(e.target.value))}
              />
              <input value={t.note || ''} placeholder="Note" onInput={(e) => set(k, 'note', e.target.value)} />
              <button title="Remove song" onClick={() => onChange(tracks.filter((_, j) => j !== k))}>
                ✕
              </button>
            </div>
          ))}
          <button class="btn tiny" onClick={() => onChange([...tracks, { name: '', rating: '', note: '' }])}>
            + Song
          </button>
        </>
      )}
    </div>
  );
}

function toIso(d) {
  if (!d) return '';
  const s = String(d);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : '';
}

/* ───────── Google Sheet link ───────── */
const SITE_JSON = 'src/data/site.json';
const idOf = (l) => String(l || '').match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/)?.[1];

function SheetLink({ gh, siteData, saved, notify }) {
  const current = siteData.site.mediaSheet || '';
  const [link, setLink] = useState(current);
  const [busy, setBusy] = useState('');
  const saveLink = async (value) => {
    if (value && !idOf(value)) return notify('That doesn’t look like a Google Sheets link (it should contain /spreadsheets/d/…).', 'bad');
    setBusy('Saving…');
    try {
      const next = { ...siteData, site: { ...siteData.site, mediaSheet: value } };
      const sha = await gh.commit([{ path: SITE_JSON, text: JSON.stringify(next, null, 2) + '\n' }], value ? 'Link Media ratings to Google Sheet' : 'Unlink Media Google Sheet');
      await saved(sha, value ? 'Linked! The site pulls from your sheet in about a minute.' : 'Unlinked. Ratings are edited here again.');
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy('');
    }
  };
  const syncNow = async () => {
    setBusy('Syncing…');
    try {
      const sha = await gh.commit(
        [{ path: 'src/data/media-sync.json', text: JSON.stringify({ requested: new Date().toISOString() }) + '\n' }],
        'Sync Media ratings from Google Sheet',
      );
      await saved(sha, 'Pulling from your sheet — live in about a minute.');
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy('');
    }
  };
  return (
    <fieldset class="sheet-link">
      <legend>Google Sheet</legend>
      {current ? (
        <>
          <p>
            Your ratings come from your Google Sheet. Edit them there; the site picks up changes every 6 hours, or right away with
            <strong> Sync now</strong>.
          </p>
          <div class="row">
            <button class="btn primary" onClick={syncNow} disabled={!!busy}>
              {busy || 'Sync now'}
            </button>
            <a class="btn ghost" href={current} target="_blank" rel="noopener">
              Open sheet ↗
            </a>
            <button class="link danger" onClick={() => confirm('Unlink the sheet and edit ratings here instead?') && saveLink('')} disabled={!!busy}>
              Unlink
            </button>
          </div>
        </>
      ) : (
        <>
          <p class="muted">
            Keep your ratings in Google Sheets instead: share the sheet as <em>Anyone with the link → Viewer</em>, paste its link here,
            and the site keeps itself up to date.
          </p>
          <div class="row">
            <input value={link} onInput={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" style="flex:1" />
            <button class="btn primary" onClick={() => saveLink(link.trim())} disabled={!!busy || !link.trim()}>
              {busy || 'Link sheet'}
            </button>
          </div>
        </>
      )}
    </fieldset>
  );
}
