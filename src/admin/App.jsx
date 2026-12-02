import { useEffect, useState, useCallback, useRef } from 'preact/hooks';
import { GitHub } from './github.js';
import { hasVault, saveVault, openVault, sessionToken, lock, forget } from './vault.js';
import { repo } from '../data/repo.js';
import PhotosPanel from './PhotosPanel.jsx';
import { SiteTextPanel, HobbiesPanel } from './SitePanels.jsx';
import MediaPanel from './MediaPanel.jsx';

export default function App({ siteUrl }) {
  const [gh, setGh] = useState(null);
  const start = async (token) => {
    const client = new GitHub(token);
    await client.check();
    setGh(client);
  };
  useEffect(() => {
    const t = sessionToken();
    if (t) start(t).catch(() => lock());
  }, []);

  if (!gh) return <Login onToken={start} />;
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

function Login({ onToken }) {
  const [mode, setMode] = useState(hasVault() ? 'unlock' : 'setup');
  const [token, setToken] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      if (mode === 'unlock') {
        await onToken(await openVault(pw));
      } else {
        if (pw.length < 8) throw new Error('Pick a password with at least 8 characters.');
        if (pw !== pw2) throw new Error('Passwords don’t match.');
        const t = token.trim();
        await onToken(t); // verifies the token first
        await saveVault(t, pw);
      }
    } catch (e2) {
      setErr(e2.status === 401 ? 'GitHub didn’t accept that token.' : e2.status === 404 ? `That token can’t see ${repo.owner}/${repo.name}.` : e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="login">
      <form class="login-card" onSubmit={submit}>
        <p class="eyebrow">Made by Vinny</p>
        <h1>Editor</h1>
        {mode === 'unlock' ? (
          <>
            <label>
              Password
              <input type="password" value={pw} onInput={(e) => setPw(e.target.value)} autoFocus autoComplete="current-password" />
            </label>
            <button class="btn primary" disabled={busy}>
              {busy ? 'Unlocking…' : 'Unlock'}
            </button>
            <button
              type="button"
              class="link"
              onClick={() => {
                if (confirm('Remove the saved key from this device? You’ll need your GitHub token to set it up again.')) {
                  forget();
                  setMode('setup');
                }
              }}
            >
              Forgot password / use a different token
            </button>
          </>
        ) : (
          <>
            <p class="muted">
              First time on this device. Paste your GitHub token (see the README for how to make one), then choose a password. Next time you’ll just
              need the password.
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
              {busy ? 'Checking…' : 'Save & sign in'}
            </button>
          </>
        )}
        {err && <p class="error">{err}</p>}
      </form>
    </div>
  );
}

/* ───────────────────────── Editor shell ───────────────────────── */

const TABS = [
  ['photos', 'Photos'],
  ['text', 'Site text'],
  ['hobbies', 'Hobbies & tabs'],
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
      <nav class="ed-tabs">
        {TABS.map(([k, label]) => (
          <button class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </nav>
      <main class="ed-main">
        {err && <p class="error">{err}</p>}
        {!tree || !siteData ? (
          <p class="muted">Loading…</p>
        ) : tab === 'photos' ? (
          <PhotosPanel {...ctx} />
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
