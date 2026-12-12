// Google Drive for MYSELF: the same sign-in as the Savings Tracker, GymBro and Glosor (the client ID in
// config.js), and only the files these apps make (the drive.file permission). MYSELF marks its own files
// with its own tag, so it never touches the other apps' files. Google's permission lasts about an hour;
// after that the next tap signs in again (a Google window may flash for a second).

export class AuthError extends Error {}

/** The request didn't reach Google or its answer didn't come back (no signal, the app went to the
 *  background, a dropped connection: Safari says "Load failed"). Nothing is lost: it's tried again later. */
export class NetworkError extends Error {}

export const lsGet = (k, fallback = null) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
export const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or blocked */ } };
export const lsDel = (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * fetch for Drive: never from the browser's cache (Safari on iOS can answer a repeat request from a stored
 * copy that then fails), and a dropped connection is tried again twice when the request is safe to repeat
 * (iOS throws "Load failed" when the app comes back from the background).
 */
export async function netFetch(url, init = {}, tries = 3) {
  const repeatable = ["GET", "HEAD", "PUT", "PATCH", "DELETE"].includes(String(init.method || "GET").toUpperCase());
  for (let i = 1; ; i++) {
    try {
      return await fetch(url, { cache: "no-store", ...init });
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      if (!repeatable || i >= tries) throw new NetworkError(err?.message || "Load failed");
      await wait(800 * i * i);          // 0.8 s, then 3.2 s
    }
  }
}

const KEY_TOKEN = "myself.googleToken";
export const FOLDER_NAME = "MYSELF";            // My Drive › MYSELF
export const FILE_NAME = "myself.json";
export const backupName = () => `myself-backup-${new Date().toISOString().slice(0, 10)}.json`;
const TAG = "myself";                           // unique to MYSELF: marks its files (appProperties)
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";

const meta = (f) => (f ? { id: f.id, version: String(f.version), link: f.webViewLink || null } : null);

export class GoogleDrive {
  constructor(clientId) {
    this.clientId = clientId;
    this.client = null;
    this._gis = null;
    this.where = `My Drive › ${FOLDER_NAME} › ${FILE_NAME}`;
    const t = lsGet(KEY_TOKEN);
    this.token = t && t.expiry > Date.now() ? t.token : null;
    this.expiry = t ? t.expiry : 0;
    this.hint = t ? t.hint : null;
  }

  tokenValid() { return Boolean(this.token) && Date.now() < this.expiry; }
  /** True when only a tap can get a new permission */
  needsTap() { return !this.tokenValid(); }
  /** Google's sign-in script must be loaded before a tap can open its window */
  get tapReady() { return Boolean(window.google?.accounts?.oauth2); }
  /** Call when the app starts, so sign-in is ready before the first tap */
  warmUp() { this.loadGis().then(() => this._ensureClient()).catch(() => {}); }

  loadGis() {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    if (!this._gis) {
      this._gis = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://accounts.google.com/gsi/client";
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => { this._gis = null; s.remove(); reject(new Error("Couldn't load Google sign-in. Check your connection.")); };
        document.head.appendChild(s);
      });
    }
    return this._gis;
  }

  _ensureClient() {
    if (this.client) return true;
    if (!window.google?.accounts?.oauth2) return false;
    this.client = window.google.accounts.oauth2.initTokenClient({
      client_id: this.clientId, scope: SCOPE,
      callback: (resp) => this._done(resp),
      error_callback: (err) => this._fail(err),
    });
    return true;
  }

  /** Must be called straight from a tap (iOS only allows the sign-in window then). */
  requestToken() {
    return new Promise((resolve, reject) => {
      if (!this._ensureClient()) {
        this.loadGis().then(() => { this._ensureClient(); reject(new Error("Google sign-in is ready now. Tap again.")); }).catch(reject);
        return;
      }
      this._resolve = resolve;
      this._reject = reject;
      // the first time: choose the account; after that the window just flashes and closes
      this.client.requestAccessToken({ prompt: this.hint ? "" : "select_account", login_hint: this.hint || undefined });
    });
  }

  _done(resp) {
    if (resp.error) return this._reject?.(new Error(resp.error_description || resp.error));
    if (!window.google.accounts.oauth2.hasGrantedAllScopes(resp, SCOPE))
      return this._reject?.(new Error("Google Drive access wasn't allowed. Tick the Drive box when you sign in."));
    this.token = resp.access_token;
    this.expiry = Date.now() + (Number(resp.expires_in || 3600) - 120) * 1000;
    lsSet(KEY_TOKEN, { token: this.token, expiry: this.expiry, hint: this.hint });
    this._resolve?.(this.token);
  }

  _fail(err) {
    const why = err?.type === "popup_closed" ? "Sign-in was closed before it finished."
      : err?.type === "popup_failed_to_open" ? "The sign-in window was blocked. Allow pop-ups for this site and tap again."
        : "Google sign-in didn't work. Try again.";
    this._reject?.(new Error(why));
  }

  setHint(email) {
    this.hint = email;
    lsSet(KEY_TOKEN, { token: this.token, expiry: this.expiry, hint: email });
  }

  /** Forget the sign-in on this phone. The permission itself isn't revoked at Google: it belongs to the
   *  shared client ID, so revoking it would sign the Savings Tracker, GymBro and Glosor out too. */
  signOut() {
    this.token = null; this.expiry = 0; this.hint = null;
    lsDel(KEY_TOKEN);
  }

  async call(method, url, { body, headers = {}, raw = false } = {}) {
    if (!this.tokenValid()) throw new AuthError("Sign in again");
    const resp = await netFetch(url, { method, body, headers: { Authorization: `Bearer ${this.token}`, ...headers } });
    if (resp.status === 401) { this.token = null; this.expiry = 0; lsSet(KEY_TOKEN, { token: null, expiry: 0, hint: this.hint }); throw new AuthError("Sign in again"); }
    if (resp.status === 404 || resp.status === 204) return null;
    if (!resp.ok) {
      let msg = `Google Drive answered ${resp.status}`;
      try { const j = await resp.json(); msg = j.error?.message || msg; } catch { /* keep msg */ }
      throw new Error(msg);
    }
    return raw ? resp.text() : resp.json();
  }

  async about() {
    const me = await this.call("GET", `${API}/about?fields=user(emailAddress,displayName)`);
    return { email: me?.user?.emailAddress || null, name: me?.user?.displayName || null };
  }

  async _find(kind) {
    const q = encodeURIComponent(`appProperties has { key='${TAG}' and value='${kind}' } and trashed=false`);
    const res = await this.call("GET", `${API}/files?q=${q}&spaces=drive&orderBy=modifiedTime desc&fields=files(id,name,version,modifiedTime,webViewLink)`);
    return res?.files?.[0] || null;
  }

  /** The data file, found by its tag (never by its name); null if it was never made or was deleted */
  async find() { return meta(await this._find("data")); }

  async getMeta(id) {
    const f = await this.call("GET", `${API}/files/${id}?fields=id,version,webViewLink,trashed`);
    return f && !f.trashed ? meta(f) : null;
  }

  async download(id) {
    const text = await this.call("GET", `${API}/files/${id}?alt=media`, { raw: true });
    return text === null ? null : JSON.parse(text);
  }

  async folder() {
    const found = await this._find("folder");
    if (found) return found.id;
    const made = await this.call("POST", `${API}/files?fields=id`, {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder", appProperties: { [TAG]: "folder" } }),
    });
    return made.id;
  }

  async create(data, { name = FILE_NAME, kind = "data" } = {}) {
    const parent = await this.folder();
    const b = `myself${Math.random().toString(36).slice(2)}`;
    const m = { name, mimeType: "application/json", parents: [parent], appProperties: { [TAG]: kind } };
    const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(m)}\r\n` +
      `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(data, null, 1)}\r\n--${b}--`;
    return meta(await this.call("POST", `${UPLOAD}/files?uploadType=multipart&fields=id,version,webViewLink`, {
      headers: { "Content-Type": `multipart/related; boundary=${b}` }, body,
    }));
  }

  async upload(id, data) {
    return meta(await this.call("PATCH", `${UPLOAD}/files/${id}?uploadType=media&fields=id,version,webViewLink`, {
      headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify(data, null, 1),
    }));
  }

  /** The weekly copies, newest first */
  async backups() {
    const q = encodeURIComponent(`appProperties has { key='${TAG}' and value='backup' } and trashed=false`);
    const res = await this.call("GET", `${API}/files?q=${q}&spaces=drive&orderBy=createdTime desc&pageSize=100&fields=files(id,createdTime)`);
    return res?.files || [];
  }

  remove(id) { return this.call("DELETE", `${API}/files/${id}`); }
}
