// Keeps the GitHub token on this device, encrypted with your editor password.
// The token never goes into the repo or the public site.
const KEY = 'mbv-editor-vault';
const SESSION = 'mbv-editor-session';
const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export const hasVault = () => !!localStorage.getItem(KEY);

export async function saveVault(token, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(token));
  localStorage.setItem(KEY, JSON.stringify({ salt: b64(salt), iv: b64(iv), ct: b64(ct) }));
  sessionStorage.setItem(SESSION, token);
}

export async function openVault(password) {
  const v = JSON.parse(localStorage.getItem(KEY));
  const key = await deriveKey(password, unb64(v.salt));
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) }, key, unb64(v.ct));
    const token = dec.decode(pt);
    sessionStorage.setItem(SESSION, token);
    return token;
  } catch {
    throw new Error('Wrong password.');
  }
}

/** Token for this browser tab, if already unlocked. */
export const sessionToken = () => sessionStorage.getItem(SESSION);
export const lock = () => sessionStorage.removeItem(SESSION);
export const forget = () => {
  lock();
  localStorage.removeItem(KEY);
};
