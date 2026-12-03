// Minimal GitHub REST client for the editor. Every save is one commit on the main branch,
// which triggers the GitHub Pages workflow to rebuild the site.
import { repo } from '../data/repo.js';

const API = 'https://api.github.com';

export class GitHub {
  constructor(token) {
    this.token = token;
    this.base = `${API}/repos/${repo.owner}/${repo.name}`;
    this.branch = repo.branch;
    this.blobCache = new Map();
  }

  async req(path, { method = 'GET', body, raw = false } = {}) {
    const res = await fetch(path.startsWith('http') ? path : this.base + path, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    if (!res.ok) {
      let msg = `${res.status}`;
      try {
        msg += ' ' + (await res.json()).message;
      } catch {}
      const limited = (res.status === 403 || res.status === 429) && /rate limit/i.test(msg);
      const err = new Error(
        limited
          ? 'GitHub asked us to slow down.'
          : res.status === 403 && /not accessible by (personal access|integration)/i.test(msg)
          ? 'Your GitHub token isn’t allowed to save to madebyvinny. On GitHub, edit the token: Repository access → include madebyvinny, and Permissions → Contents → Read and write. Then try again (no need to paste it again).'
          : `GitHub: ${msg}`,
      );
      err.status = res.status;
      if (limited) {
        err.rateLimited = true;
        const reset = +res.headers.get('x-ratelimit-reset');
        err.wait = +res.headers.get('retry-after') || (reset ? Math.max(5, reset - Date.now() / 1000) : 60);
      }
      throw err;
    }
    if (raw) return res;
    return res.status === 204 ? null : res.json();
  }

  /** Confirms the token works and can write to the repo. */
  async check() {
    const r = await this.req('');
    if (!r.permissions?.push) throw new Error('This token can read the repo but not save changes. Give it "Contents: Read and write".');
    return r;
  }

  async head() {
    const ref = await this.req(`/git/ref/heads/${this.branch}`);
    return ref.object.sha;
  }

  /** Every file path in the repo → blob sha. */
  async tree() {
    const sha = await this.head();
    const t = await this.req(`/git/trees/${sha}?recursive=1`);
    const files = new Map();
    for (const e of t.tree) if (e.type === 'blob') files.set(e.path, e.sha);
    return { sha, files };
  }

  async text(path) {
    const res = await this.req(`/contents/${encodeURI(path)}?ref=${this.branch}`, { raw: true });
    return res.text();
  }
  async json(path) {
    return JSON.parse(await this.text(path));
  }

  /** Object URL for a blob (used for photo thumbnails in the editor). */
  async blobUrl(sha, heic = false) {
    if (!this.blobCache.has(sha)) {
      this.blobCache.set(
        sha,
        this.req(`/git/blobs/${sha}`, { raw: true })
          .then((r) => r.blob())
          .then(async (b) => {
            if (!heic) return b;
            // HEIC uploaded straight to GitHub: convert so the browser can show a preview
            const { heicTo } = await import('heic-to');
            return heicTo({ blob: b, type: 'image/jpeg', quality: 0.6 });
          })
          .then((b) => URL.createObjectURL(b)),
      );
    }
    return this.blobCache.get(sha);
  }

  /**
   * Commit a set of changes in one go.
   * change = { path, text } | { path, base64 } | { path, sha } (reuse existing blob) | { path, remove: true }
   */
  async commit(changes, message, onProgress = () => {}, { paced = false } = {}) {
    // Upload binary files first (a few at a time). GitHub allows ~80 uploads a minute and
    // ~500 an hour; "paced" keeps big batches under that, and if GitHub still says
    // "slow down" we wait the time it asks for and carry on.
    const entries = [];
    const uploads = changes.filter((c) => c.base64);
    let done = 0;
    const queue = [...uploads];
    const worker = async () => {
      while (queue.length) {
        const c = queue.shift();
        const started = Date.now();
        for (;;) {
          try {
            const b = await this.req('/git/blobs', { method: 'POST', body: { content: c.base64, encoding: 'base64' } });
            c.sha = b.sha;
            break;
          } catch (e) {
            if (!e.rateLimited) throw e;
            for (let s = Math.ceil(e.wait); s > 0; s--) {
              onProgress(done, uploads.length, `GitHub asked for a breather. Carrying on in ${s > 90 ? `${Math.ceil(s / 60)} min` : `${s}s`}…`);
              await new Promise((r) => setTimeout(r, 1000));
            }
          }
        }
        onProgress(++done, uploads.length);
        if (paced) await new Promise((r) => setTimeout(r, Math.max(0, 3000 - (Date.now() - started))));
      }
    };
    await Promise.all([worker(), worker(), worker()]);

    for (const c of changes) {
      if (c.remove) entries.push({ path: c.path, mode: '100644', type: 'blob', sha: null });
      else if (c.text != null) entries.push({ path: c.path, mode: '100644', type: 'blob', content: c.text });
      else entries.push({ path: c.path, mode: '100644', type: 'blob', sha: c.sha });
    }

    for (let attempt = 0; ; attempt++) {
      try {
        const parent = await this.head();
        const parentCommit = await this.req(`/git/commits/${parent}`);
        const tree = await this.req('/git/trees', { method: 'POST', body: { base_tree: parentCommit.tree.sha, tree: entries } });
        const commit = await this.req('/git/commits', {
          method: 'POST',
          body: { message: `${message}\n\n(saved from the site editor)`, tree: tree.sha, parents: [parent] },
        });
        await this.req(`/git/refs/heads/${this.branch}`, { method: 'PATCH', body: { sha: commit.sha } });
        return commit.sha;
      } catch (e) {
        // Someone else (or another tab) saved at the same moment — retry on top of it.
        if (attempt < 2 && (e.status === 409 || e.status === 422)) continue;
        if (e.rateLimited && attempt < 6) {
          onProgress(done, uploads.length, 'GitHub asked for a breather. Finishing this batch shortly…');
          await new Promise((r) => setTimeout(r, Math.ceil(e.wait) * 1000));
          continue;
        }
        throw e;
      }
    }
  }

  /** Latest site build status, or null if the token can't see Actions. */
  async deployStatus() {
    try {
      const r = await this.req(`/actions/runs?branch=${this.branch}&per_page=1`);
      const run = r.workflow_runs?.[0];
      return run ? { status: run.status, conclusion: run.conclusion, sha: run.head_sha, url: run.html_url } : null;
    } catch {
      return null;
    }
  }
}

export const toBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
