// Face ID lock for MYSELF: a passkey made on this phone (kept in iCloud Keychain) that has to be confirmed
// with Face ID, or the phone's passcode, when MYSELF opens. There's no server: MYSELF asks the phone to
// confirm the passkey and checks that the phone reports it verified you. It locks the app's screen on this
// device; it isn't encryption.
import { lsGet, lsSet, lsDel } from './drive.js';

const KEY = 'myself.lock';
const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s) => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b + '='.repeat((4 - (b.length % 4)) % 4)), (c) => c.charCodeAt(0));
};
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
/** The "user verified" flag of the authenticator data: Face ID, Touch ID or the passcode was used */
const verified = (authData) => Boolean(authData && authData.byteLength > 32 && (new Uint8Array(authData)[32] & 0x04));

function explain(err) {
  const name = err && err.name;
  if (name === 'NotAllowedError' || name === 'AbortError') return 'Face ID was cancelled or didn\'t match.';
  if (name === 'SecurityError') return 'Face ID can\'t be used on this page.';
  return (err && err.message) || 'Face ID didn\'t work.';
}

export const lockOn = () => Boolean(lsGet(KEY));

/** Whether this phone or browser can do it (a passkey checked with Face ID, Touch ID or a passcode) */
export async function canLock() {
  if (!window.PublicKeyCredential || !navigator.credentials || !window.isSecureContext) return false;
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}

/** Make the passkey (call straight from a tap). The phone asks for Face ID before saving it. */
export async function setUpLock() {
  let cred;
  try {
    cred = await navigator.credentials.create({
      publicKey: {
        rp: { name: 'MYSELF', id: location.hostname },
        user: { id: random(16), name: 'MYSELF lock', displayName: 'MYSELF lock' },
        challenge: random(32),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        timeout: 60000,
        attestation: 'none'
      }
    });
  } catch (err) {
    throw new Error(explain(err));
  }
  if (!cred) throw new Error('Face ID didn\'t work.');
  const ad = typeof cred.response.getAuthenticatorData === 'function' ? cred.response.getAuthenticatorData() : null;
  if (ad && !verified(ad)) throw new Error('Face ID wasn\'t used, so the lock wasn\'t turned on.');
  lsSet(KEY, { id: toB64(cred.rawId), at: Date.now() });
}

/** Confirm the passkey with Face ID (call straight from a tap). Resolves when it's you. */
export async function unlock() {
  const info = lsGet(KEY);
  if (!info) return;
  let a;
  try {
    a = await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: fromB64(info.id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60000
      }
    });
  } catch (err) {
    throw new Error(explain(err));
  }
  if (!a || !verified(a.response.authenticatorData)) throw new Error('Face ID wasn\'t confirmed.');
}

export function turnOffLock() { lsDel(KEY); }
