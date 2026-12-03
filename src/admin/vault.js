// Password-only login for the editor.
//
// The GitHub token is encrypted with your editor password and published as
// /editor-key.json on the site, so any device only needs the password.
// Once unlocked, a device stays signed in until you press "Lock".
// (Simple on purpose: anyone who guesses the password could edit the site,
// so use a password you don't use anywhere else.)
import { repo } from '../data/repo.js';

const KEY_PATH = 'public/editor-key.json';
const REMEMBER = 'mbv-editor-token';
const OLD_VAULT = 'mbv-editor-vault';
const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function lockToken(token, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, 600000);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(token));
  return { v: 1, it: 600000, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

export async function unlockToken(box, password) {
  const key = await deriveKey(password, unb64(box.salt), box.it || 310000);
  try {
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)));
  } catch {
    throw new Error('Wrong password.');
  }
}

/** The published key file, read from the live site (or GitHub if the site hasn't rebuilt yet). */
export async function fetchPublishedKey(siteBase) {
  for (const url of [
    `${siteBase.replace(/\/$/, '')}/editor-key.json`,
    `https://raw.githubusercontent.com/${repo.owner}/${repo.name}/${repo.branch}/${KEY_PATH}`,
  ]) {
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok) return await r.json();
    } catch {}
  }
  return null;
}

export const keyFileChange = async (token, password) => ({
  path: KEY_PATH,
  text: JSON.stringify(await lockToken(token, password)) + '\n',
});

// This device's sign-in
export const rememberedToken = () => localStorage.getItem(REMEMBER) || sessionStorage.getItem('mbv-editor-session');
export const remember = (token) => localStorage.setItem(REMEMBER, token);
export const lock = () => {
  localStorage.removeItem(REMEMBER);
  sessionStorage.removeItem('mbv-editor-session');
};

// Older setups kept an encrypted key only on the device
export const oldVault = () => {
  try {
    return JSON.parse(localStorage.getItem(OLD_VAULT));
  } catch {
    return null;
  }
};
export const clearOldVault = () => localStorage.removeItem(OLD_VAULT);
