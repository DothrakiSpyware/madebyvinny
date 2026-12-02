import { useEffect, useState } from 'preact/hooks';

const MEDIA_JSON = 'src/data/media.json';
const RATINGS = ['', 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

export default function MediaPanel({ gh, siteData, saved, notify }) {
  const subs = siteData.categories.filter((c) => c.type === 'media').flatMap((c) => c.subs);
  const [orig, setOrig] = useState(null);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState(subs[0]?.slug);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    gh.json(MEDIA_JSON)
      .catch(() => ({}))
      .then((d) => {
        setOrig(d);
        setData(JSON.parse(JSON.stringify(d)));
      });
  }, []);

  if (!subs.length) return <p class="muted">No ratings-list hobby exists. Add one under “Hobbies & tabs”.</p>;
  if (!data) return <p class="muted">Loading…</p>;

  const items = data[tab] || [];
  const setItems = (fn) => setData((d) => ({ ...d, [tab]: fn(d[tab] || []) }));
  const upd = (i, k, v) => setItems((a) => a.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  const move = (i, d) =>
    setItems((a) => {
      const b = [...a];
      if (i + d < 0 || i + d >= b.length) return b;
      [b[i], b[i + d]] = [b[i + d], b[i]];
      return b;
    });
  const dirty = JSON.stringify(data) !== JSON.stringify(orig);

  const save = async () => {
    setBusy(true);
    try {
      // drop empty fields so the file stays tidy
      const clean = {};
      for (const [k, list] of Object.entries(data))
        clean[k] = list
          .filter((it) => it.title?.trim())
          .map((it) => Object.fromEntries(Object.entries(it).filter(([, v]) => v !== '' && v != null)));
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
      <div class="row between">
        <h2>Media ratings</h2>
        <button class="btn primary" onClick={() => setItems((a) => [{ title: '', by: '', rating: '', date: '', note: '', link: '' }, ...a])}>
          + Add
        </button>
      </div>
      <div class="pills">
        {subs.map((s) => (
          <button class={tab === s.slug ? 'on' : ''} onClick={() => setTab(s.slug)}>
            {s.name} <small>{(data[s.slug] || []).length}</small>
          </button>
        ))}
      </div>
      {items.length === 0 && <p class="empty">Nothing here yet.</p>}
      {items.map((it, i) => (
        <div class="card-edit">
          <div class="grid3">
            <label class="span2">
              Title
              <input value={it.title || ''} onInput={(e) => upd(i, 'title', e.target.value)} />
            </label>
            <label>
              Rating
              <select value={it.rating ?? ''} onChange={(e) => upd(i, 'rating', e.target.value === '' ? '' : Number(e.target.value))}>
                {RATINGS.map((r) => (
                  <option value={r}>{r === '' ? '—' : `${r} ★`}</option>
                ))}
              </select>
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
              Link <em>optional</em>
              <input value={it.link || ''} placeholder="https://…" onInput={(e) => upd(i, 'link', e.target.value)} />
            </label>
          </div>
          <label>
            Note
            <textarea rows={2} value={it.note || ''} onInput={(e) => upd(i, 'note', e.target.value)} />
          </label>
          <div class="row">
            <button class="btn tiny" onClick={() => move(i, -1)}>
              ↑
            </button>
            <button class="btn tiny" onClick={() => move(i, 1)}>
              ↓
            </button>
            <button class="btn tiny danger" onClick={() => setItems((a) => a.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        </div>
      ))}
      <div class="row between sticky-actions">
        <span class="muted">{dirty ? 'You have unsaved changes.' : ''}</span>
        <button class="btn primary" onClick={save} disabled={busy || !dirty}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </section>
  );
}

function toIso(d) {
  if (!d) return '';
  const s = String(d);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : '';
}
