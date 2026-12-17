import { useEffect, useState, useCallback, useRef } from 'preact/hooks';
import { GitHub } from './github.js';
import {
  fetchPublishedKey,
  unlockToken,
  keyFileChange,
  rememberedToken,
  remember,
  lock,
  oldVault,
  clearOldVault,
} from './vault.js';
import { repo } from '../data/repo.js';
import PhotosPanel from './PhotosPanel.jsx';
import InboxPanel, { inboxPhotos } from './InboxPanel.jsx';
import { SiteTextPanel, HobbiesPanel } from './SitePanels.jsx';
import MediaPanel from './MediaPanel.jsx';
import { FrontPagePanel, ScenePanel } from './FrontPanels.jsx';

export default function App({ siteUrl }) {
  const [gh, setGh] = useState(null);
  const [checking, setChecking] = useState(!!rememberedToken());
  const [expired, setExpired] = useState(false);

  const start = async (token) => {
    const client = new GitHub(token);
    await client.check();
    remember(token); // this device stays signed in until "Lock"
    setGh(client);
    return client;
  };
  useEffect(() => {
    const t = rememberedToken();
    if (!t) return;
    start(t)
      .catch((e) => {
        lock();
        if (e.status === 401) setExpired(true);
      })
      .finally(() => setChecking(false));
  }, []);

  if (checking) return <div class="login"><p class="muted">Signing in…</p></div>;
  if (!gh) return <Login onToken={start} siteUrl={siteUrl} expired={expired} />;
  return (
    <Editor
      gh={gh}
      siteUrl={siteUrl}
      onLock={() => {
        lock();
        setGh(null);
      }}
    />
  );
}

/* ───────────────────────── Login ───────────────────────── */

function Login({ onToken, siteUrl, expired }) {
  const [published, setPublished] = useState(undefined); // undefined = loading
  const [mode, setMode] = useState('loading');
  const [token, setToken] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState(expired ? 'Your GitHub token has expired. Paste a new one to keep editing.' : '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchPublishedKey(siteUrl).then((k) => {
      setPublished(k);
      setMode(!expired && (k || oldVault()) ? 'unlock' : 'setup');
    });
  }, []);

  const explain = (e) =>
    e.status === 401 ? 'GitHub didn’t accept that token.' : e.status === 404 ? `That token can’t see ${repo.owner}/${repo.name}.` : e.message;

  const unlock = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      let token = null;
      for (const box of [published, oldVault()].filter(Boolean)) {
        try {
          token = await unlockToken(box, pw);
          break;
        } catch {}
      }
      if (!token) throw new Error('Wrong password.');
      const client = await onToken(token);
      // Moving from the old "per device" setup: publish the key so every device just needs the password.
      if (!published) await client.commit([await keyFileChange(token, pw)], 'Editor: password-only sign-in');
      clearOldVault();
    } catch (e2) {
      if (e2.status === 401) {
        setMode('setup');
        setErr('Your GitHub token has expired. Paste a new one to keep editing.');
      } else setErr(explain(e2));
    } finally {
      setBusy(false);
    }
  };

  const setup = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (pw.length < 8) throw new Error('Pick a password with at least 8 characters.');
      if (pw !== pw2) throw new Error('Passwords don’t match.');
      const t = token.trim();
      // Save the password first; only sign in once that worked (so a token that can't write fails here)
      const client = new GitHub(t);
      await client.check();
      await client.commit([await keyFileChange(t, pw)], 'Editor: set password');
      await onToken(t);
      clearOldVault();
    } catch (e2) {
      setErr(explain(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="login">
      <form class="login-card" onSubmit={mode === 'unlock' ? unlock : setup}>
        <p class="eyebrow">Made by Vinny</p>
        <h1>Editor</h1>
        {mode === 'loading' && <p class="muted">Loading…</p>}
        {mode === 'unlock' && (
          <>
            <label>
              Password
              <input type="password" value={pw} onInput={(e) => setPw(e.target.value)} autoFocus autoComplete="current-password" />
            </label>
            <button class="btn primary" disabled={busy || !pw}>
              {busy ? 'Unlocking…' : 'Sign in'}
            </button>
            <button
              type="button"
              class="link"
              onClick={() => {
                setMode('setup');
                setErr('');
              }}
            >
              Change password / new GitHub token
            </button>
          </>
        )}
        {mode === 'setup' && (
          <>
            <p class="muted">
              {published
                ? 'Paste your GitHub token and choose a new password. This replaces the old password everywhere.'
                : 'One-time setup: paste your GitHub token and choose a password. After this, any device only needs the password.'}
            </p>
            <label>
              GitHub token
              <input type="password" value={token} onInput={(e) => setToken(e.target.value)} placeholder="github_pat_…" autoFocus />
            </label>
            <label>
              Choose a password
              <input type="password" value={pw} onInput={(e) => setPw(e.target.value)} autoComplete="new-password" />
            </label>
            <label>
              Repeat password
              <input type="password" value={pw2} onInput={(e) => setPw2(e.target.value)} autoComplete="new-password" />
            </label>
            <button class="btn primary" disabled={busy || !token}>
              {busy ? 'Saving…' : 'Save & sign in'}
            </button>
            {(published || oldVault()) && (
              <button type="button" class="link" onClick={() => setMode('unlock')}>
                ← Back to password sign-in
              </button>
            )}
          </>
        )}
        {err && <p class="error">{err}</p>}
      </form>
    </div>
  );
}

/* ───────────────────────── Editor shell ───────────────────────── */

const TABS = [
  ['inbox', 'Unsorted'],
  ['photos', 'Photo stacks'],
  ['front', 'Front page'],
  ['scene', 'Scene layout'],
  ['text', 'Site text'],
  ['hobbies', 'World & zones'],
  ['media', 'Media ratings'],
];

function Editor({ gh, siteUrl, onLock }) {
  const [tab, setTab] = useState('photos');
  const [tree, setTree] = useState(null);
  const [siteData, setSiteData] = useState(null);
  const [toast, setToast] = useState(null);
  const [deploy, setDeploy] = useState(null);
  const [err, setErr] = useState('');
  const poll = useRef();

  const refresh = useCallback(async () => {
    const [t, s] = await Promise.all([gh.tree(), gh.json('src/data/site.json')]);
    setTree(t);
    setSiteData(s);
    return t;
  }, [gh]);

  useEffect(() => {
    refresh().catch((e) => setErr(e.message));
  }, [refresh]);

  const notify = (msg, kind = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 5000);
  };

  // Called after every save: refresh, then watch the site rebuild.
  const saved = async (commitSha, msg = 'Saved!') => {
    notify(msg);
    await refresh();
    clearInterval(poll.current);
    setDeploy({ status: 'queued' });
    let tries = 0;
    poll.current = setInterval(async () => {
      const d = await gh.deployStatus();
      tries++;
      if (!d) {
        setDeploy({ status: 'unknown' });
        clearInterval(poll.current);
        return;
      }
      if (d.sha === commitSha) setDeploy(d);
      if ((d.sha === commitSha && d.status === 'completed') || tries > 60) clearInterval(poll.current);
    }, 5000);
  };
  useEffect(() => () => clearInterval(poll.current), []);

  const ctx = { gh, tree, siteData, refresh, saved, notify };

  return (
    <div class="editor">
      <header class="ed-top">
        <a class="ed-logo" href={siteUrl}>
          Made by <span>Vinny</span> <small>Editor</small>
        </a>
        <DeployBadge d={deploy} />
        <div class="ed-actions">
          <a class="btn ghost" href={siteUrl} target="_blank" rel="noopener">
            View site ↗
          </a>
          <button class="btn ghost" onClick={onLock}>
            Lock
          </button>
        </div>
      </header>
      <PhoneSetup gh={gh} siteUrl={siteUrl} notify={notify} />
      <nav class="ed-tabs">
        {TABS.map(([k, label]) => (
          <button class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {label}
            {k === 'inbox' && tree && inboxPhotos(tree).length > 0 && <small class="count-pill">{inboxPhotos(tree).length}</small>}
          </button>
        ))}
      </nav>
      <main class="ed-main">
        {err && <p class="error">{err}</p>}
        {!tree || !siteData ? (
          <p class="muted">Loading…</p>
        ) : tab === 'inbox' ? (
          <InboxPanel {...ctx} />
        ) : tab === 'photos' ? (
          <PhotosPanel {...ctx} />
        ) : tab === 'front' ? (
          <FrontPagePanel {...ctx} siteUrl={siteUrl} />
        ) : tab === 'scene' ? (
          <ScenePanel {...ctx} siteUrl={siteUrl} />
        ) : tab === 'text' ? (
          <SiteTextPanel {...ctx} />
        ) : tab === 'hobbies' ? (
          <HobbiesPanel {...ctx} />
        ) : (
          <MediaPanel {...ctx} />
        )}
      </main>
      {toast && <div class={`toast ${toast.kind}`}>{toast.msg}</div>}
    </div>
  );
}

function DeployBadge({ d }) {
  if (!d) return <span />;
  if (d.status === 'unknown') return <span class="badge">Saved · live in ~1–2 min</span>;
  if (d.status !== 'completed') return <span class="badge busy">Publishing…</span>;
  if (d.conclusion === 'success') return <span class="badge good">Live ✓</span>;
  return (
    <a class="badge bad" href={d.url} target="_blank" rel="noopener">
      Publish failed — details
    </a>
  );
}

/* If this device is signed in but no password has been saved to the site yet,
   other devices (your phone) would be asked for the GitHub token. Fix it right here. */
function PhoneSetup({ gh, siteUrl, notify }) {
  const [need, setNeed] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    fetchPublishedKey(siteUrl).then((k) => setNeed(!k));
  }, []);
  if (!need) return null;
  const save = async (e) => {
    e.preventDefault();
    setErr('');
    if (pw.length < 8) return setErr('Pick a password with at least 8 characters.');
    if (pw !== pw2) return setErr('Passwords don’t match.');
    setBusy(true);
    try {
      await gh.commit([await keyFileChange(gh.token, pw)], 'Editor: set password');
      clearOldVault();
      setNeed(false);
      notify('Password saved! On your phone, open the editor and just enter the password (give it a minute to go live).');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form class="phone-setup" onSubmit={save}>
      <strong>One more step: set your editor password</strong>
      <p class="muted">
        Right now only this device is signed in. Choose a password and every other device (like your phone) will only need that — no
        GitHub token.
      </p>
      <div class="grid3">
        <label>
          Password
          <input type="password" value={pw} onInput={(e) => setPw(e.target.value)} autoComplete="new-password" />
        </label>
        <label>
          Repeat password
          <input type="password" value={pw2} onInput={(e) => setPw2(e.target.value)} autoComplete="new-password" />
        </label>
        <label>
          &nbsp;
          <button class="btn primary" disabled={busy || !pw}>
            {busy ? 'Saving…' : 'Save password'}
          </button>
        </label>
      </div>
      {err && <p class="error">{err}</p>}
    </form>
  );
}
