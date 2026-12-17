import { useState } from 'preact/hooks';
import { toBase64 } from './github.js';
import { slugify } from './photos.js';
import { addedPieces } from '../lib/placement.js';

const SITE_JSON = 'src/data/site.json';
const clone = (x) => JSON.parse(JSON.stringify(x));
const saveSiteJson = (data) => ({ path: SITE_JSON, text: JSON.stringify(data, null, 2) + '\n' });

function SaveBar({ busy, onSave, dirty }) {
  return (
    <div class="row between sticky-actions">
      <span class="muted">{dirty ? 'You have unsaved changes.' : ''}</span>
      <button class="btn primary" onClick={onSave} disabled={busy || !dirty}>
        {busy ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
}

/* ───────────────────────── Site text ───────────────────────── */

export function SiteTextPanel({ gh, siteData, saved, notify }) {
  const [s, setS] = useState(() => clone(siteData.site));
  const [resume, setResume] = useState(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(s) !== JSON.stringify(siteData.site) || !!resume;
  const set = (k, v) => setS((o) => ({ ...o, [k]: v }));
  const setContact = (k, v) => setS((o) => ({ ...o, contact: { ...o.contact, [k]: v } }));
  const setAbout = (i, k, v) => setS((o) => ({ ...o, about: o.about.map((a, j) => (j === i ? { ...a, [k]: v } : a)) }));

  const save = async () => {
    setBusy(true);
    try {
      const next = clone(s);
      const changes = [];
      if (resume) {
        changes.push({ path: 'public/resume.pdf', base64: await toBase64(resume) });
        next.contact.resume = '/resume.pdf';
      }
      changes.push(saveSiteJson({ ...siteData, site: next }));
      const sha = await gh.commit(changes, 'Update site text');
      setResume(null);
      await saved(sha, 'Site text saved!');
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h2>Site text</h2>
      <fieldset>
        <legend>Under construction notice</legend>
        <label class="check">
          <input
            type="checkbox"
            checked={!!s.construction?.enabled}
            onChange={(e) => set('construction', { ...s.construction, enabled: e.target.checked })}
          />
          Show the “changes in progress” line at the bottom of the screen (and in List view)
        </label>
        <label>
          Message
          <textarea
            rows={3}
            value={s.construction?.message || ''}
            onInput={(e) => set('construction', { ...s.construction, message: e.target.value })}
          />
        </label>
      </fieldset>

      <fieldset>
        <legend>About me (the ABOUT.TXT file in List view)</legend>
        <label>
          Heading
          <input value={s.welcome || ''} onInput={(e) => set('welcome', e.target.value)} />
        </label>
        <label>
          Intro <em>blank line = new paragraph</em>
          <textarea rows={6} value={s.intro.join('\n\n')} onInput={(e) => set('intro', e.target.value.split(/\n\s*\n/))} />
        </label>
        <label>
          Tagline <em>used for link previews / search results</em>
          <input value={s.tagline} onInput={(e) => set('tagline', e.target.value)} />
        </label>
      </fieldset>

      <fieldset>
        <legend>About me — sections</legend>
        {s.about.map((a, i) => (
          <div class="card-edit">
            <div class="row between">
              <strong>Box {i + 1}</strong>
              <button class="link danger" onClick={() => set('about', s.about.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
            <label>
              Heading
              <input value={a.title} onInput={(e) => setAbout(i, 'title', e.target.value)} />
            </label>
            <label>
              Text
              <textarea rows={3} value={a.text} onInput={(e) => setAbout(i, 'text', e.target.value)} />
            </label>
          </div>
        ))}
        <button class="btn ghost" onClick={() => set('about', [...s.about, { title: '', text: '' }])}>
          + Add box
        </button>
      </fieldset>

      <fieldset>
        <legend>Contact links</legend>
        <p class="muted">Leave a box empty to hide that link.</p>
        <div class="grid2">
          {[
            ['email', 'Email address', 'you@example.com'],
            ['linkedin', 'LinkedIn URL', 'https://www.linkedin.com/in/…'],
            ['instagram', 'Instagram URL', 'https://instagram.com/…'],
            ['github', 'GitHub URL', 'https://github.com/…'],
          ].map(([k, label, ph]) => (
            <label>
              {label}
              <input value={s.contact[k]} placeholder={ph} onInput={(e) => setContact(k, e.target.value)} />
            </label>
          ))}
        </div>
        <label>
          Résumé (PDF)
          <input type="file" accept="application/pdf" onChange={(e) => setResume(e.target.files[0] || null)} />
        </label>
        {s.contact.resume && !resume && (
          <p class="muted">
            A résumé is uploaded.{' '}
            <button class="link danger" onClick={() => setContact('resume', '')}>
              Hide résumé link
            </button>
          </p>
        )}
      </fieldset>

      <fieldset>
        <legend>Other</legend>
        <label class="check">
          <input type="checkbox" checked={s.showPhotoLocations} onChange={(e) => set('showPhotoLocations', e.target.checked)} />
          Show maps for photos that have location info
        </label>
        <div class="grid2">
          <label>
            Site name
            <input value={s.name} onInput={(e) => set('name', e.target.value)} />
          </label>
          <label>
            Your name (footer)
            <input value={s.owner} onInput={(e) => set('owner', e.target.value)} />
          </label>
        </div>
      </fieldset>
      <SaveBar busy={busy} dirty={dirty} onSave={save} />
    </section>
  );
}

/* ───────────────────────── Hobbies & tabs ───────────────────────── */

const RESERVED = ['admin', '_astro', 'resume', 'about'];

// Things in the landscape a hobby can live at: every art file in src/world/ whose name doesn't
// start with a number (so a new bike.svg shows up here by itself). Lights, clouds, the secret
// cloud and the cabin (always "under construction") are left out.
const KNOWN = { mountains: 'Mountains', dock: 'Dock & kayak', workbench: 'Workbench & CRT', easel: 'Easel', grill: 'Grill', radio: 'Radio' };
// (the list is worked out from the files when the site builds: see pages/admin/index.astro)
const ART_NAMES = (() => {
  try {
    return JSON.parse(document.getElementById('art-names').textContent);
  } catch {
    return Object.keys(KNOWN);
  }
})();
const BASE_OBJECTS = [
  ['', 'Not on the map (List view only)'],
  ...ART_NAMES.map((n) => [n, KNOWN[n] || n.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())]),
];
const filtersText = (c) => (c.filters || []).map((f) => f.label).join(', ');
const parseFilters = (t) =>
  t
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((label) => ({ key: slugify(label), label }));

export function HobbiesPanel({ gh, siteData, tree, saved, notify }) {
  // plus pictures added in Scene layout, by their name
  const OBJECTS = [
    ...BASE_OBJECTS,
    ...addedPieces(siteData.world?.items)
      .filter((a) => !BASE_OBJECTS.some(([v]) => v === a.name))
      .map((a) => [a.name, `${a.name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())} (added picture)`]),
  ];
  const [cats, setCats] = useState(() => clone(siteData.categories));
  const [cabin, setCabin] = useState(siteData.world?.cabinMessage || '');
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(cats) !== JSON.stringify(siteData.categories) || cabin !== (siteData.world?.cabinMessage || '');

  const photosIn = (prefix) => [...tree.files.keys()].filter((p) => p.startsWith(`src/content/gallery/${prefix}/`)).length;

  const upd = (i, patch) => setCats((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const moveCat = (i, d) =>
    setCats((cs) => {
      const a = [...cs];
      if (i + d < 0 || i + d >= a.length) return a;
      [a[i], a[i + d]] = [a[i + d], a[i]];
      return a;
    });
  const uniq = (base, taken) => {
    let s = base || 'new';
    for (let n = 2; taken.includes(s) || RESERVED.includes(s); n++) s = `${base}-${n}`;
    return s;
  };

  const addCat = () => {
    const name = prompt('Name of the new hobby?');
    if (!name) return;
    const type = confirm('Is this a PHOTOS hobby?\n\nOK = photo stacks\nCancel = ratings list (like Media)') ? 'photos' : 'media';
    setCats((cs) => [...cs, { slug: uniq(slugify(name), cs.map((c) => c.slug)), name, type, blurb: '', accent: '#7dfc9a', object: '', status: 'soon', subs: [], filters: [] }]);
  };
  const removeCat = (i) => {
    const c = cats[i];
    if (c.type === 'photos' && photosIn(c.slug)) return notify(`Delete or move the photo stacks in ${c.name} first.`, 'bad');
    if (confirm(`Remove the ${c.name} hobby from the site?`)) setCats((cs) => cs.filter((_, j) => j !== i));
  };
  const addSub = (i) => {
    const name = prompt('Name of the new tab?');
    if (!name) return;
    const c = cats[i];
    if (c.type === 'photos' && c.subs.length === 0 && photosIn(c.slug))
      return notify(`${c.name} already has stacks without tabs — adding tabs would hide them. Delete those stacks first.`, 'bad');
    upd(i, { subs: [...c.subs, { slug: uniq(slugify(name), c.subs.map((s) => s.slug)), name }] });
  };
  const removeSub = (i, k) => {
    const c = cats[i];
    const s = c.subs[k];
    if (c.type === 'photos' && photosIn(`${c.slug}/${s.slug}`)) return notify(`Delete or move the photo stacks in ${s.name} first.`, 'bad');
    if (c.type === 'photos' && c.subs.length === 1 && photosIn(c.slug)) return notify('A hobby with photos needs at least one tab.', 'bad');
    if (confirm(`Remove the ${s.name} tab?`)) upd(i, { subs: c.subs.filter((_, j) => j !== k) });
  };

  const save = async () => {
    setBusy(true);
    try {
      const taken = cats.filter((c) => c.object).map((c) => c.object);
      const dup = taken.find((o, i) => taken.indexOf(o) !== i);
      if (dup) throw new Error(`Two hobbies are both at the ${OBJECTS.find((o) => o[0] === dup)[1]}. Pick a different spot for one.`);
      const sha = await gh.commit(
        [saveSiteJson({ ...siteData, categories: cats, world: { ...siteData.world, cabinMessage: cabin } })],
        'Update world zones',
      );
      await saved(sha, 'Hobbies saved!');
    } catch (e) {
      notify(e.message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <div class="row between">
        <h2>World & zones</h2>
        <button class="btn ghost" onClick={addCat}>
          + Add hobby
        </button>
      </div>
      <p class="muted">
        Each hobby lives at a spot in the landscape. <strong>Live</strong> ones can be clicked into; <strong>Coming soon</strong> ones
        just say so. Tabs become the on/off switches, and <strong>Filters</strong> become the dials (each entry gets a box for each one).
      </p>
      <fieldset>
        <legend>The cabin (always locked)</legend>
        <label>
          What it says when someone tries to go in
          <input value={cabin} onInput={(e) => setCabin(e.target.value)} placeholder="Still building…" />
        </label>
      </fieldset>
      {cats.map((c, i) => (
        <fieldset class="hobby" style={`--c:${c.accent}`}>
          <div class="row between">
            <legend>
              {c.name} <small class="muted">({c.type === 'photos' ? 'photo stacks' : 'ratings list'})</small>
            </legend>
            <div class="row">
              <button class="btn tiny" onClick={() => moveCat(i, -1)} title="Move up">
                ↑
              </button>
              <button class="btn tiny" onClick={() => moveCat(i, 1)} title="Move down">
                ↓
              </button>
              <button class="btn tiny danger" onClick={() => removeCat(i)}>
                Remove
              </button>
            </div>
          </div>
          <div class="grid3">
            <label>
              Name
              <input value={c.name} onInput={(e) => upd(i, { name: e.target.value })} />
            </label>
            <label class="span2">
              Short description
              <input value={c.blurb} onInput={(e) => upd(i, { blurb: e.target.value })} />
            </label>
          </div>
          <div class="grid3">
            <label>
              Where in the world
              <select value={c.object || ''} onChange={(e) => upd(i, { object: e.target.value })}>
                {OBJECTS.map(([v, l]) => (
                  <option value={v}>{l}</option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select value={c.status || 'live'} onChange={(e) => upd(i, { status: e.target.value })}>
                <option value="live">Live</option>
                <option value="soon">Coming soon</option>
              </select>
            </label>
            {c.type === 'photos' && (
              <label>
                Filters <em>comma-separated</em>
                <input
                  defaultValue={filtersText(c)}
                  placeholder="e.g. State, Difficulty"
                  onChange={(e) => upd(i, { filters: parseFilters(e.target.value) })}
                />
              </label>
            )}
          </div>
          <div class="subs">
            <span class="muted">Tabs:</span>
            {c.subs.length === 0 && <span class="muted">none</span>}
            {c.subs.map((s, k) => (
              <span class="sub-chip">
                <input
                  value={s.name}
                  size={Math.max(4, s.name.length)}
                  onInput={(e) => upd(i, { subs: c.subs.map((x, j) => (j === k ? { ...x, name: e.target.value } : x)) })}
                />
                <button onClick={() => removeSub(i, k)} title="Remove tab">
                  ✕
                </button>
              </span>
            ))}
            <button class="btn tiny" onClick={() => addSub(i)}>
              + Tab
            </button>
          </div>
        </fieldset>
      ))}
      <SaveBar busy={busy} dirty={dirty} onSave={save} />
    </section>
  );
}
