import { useEffect, useState } from 'react';

// Device-local app lock using a WebAuthn platform authenticator (fingerprint / Face ID / Windows Hello).
// The credential never leaves this device and is only used to prove the person present is the device owner.
// It is a convenience lock on top of the Supabase session, not a replacement for it.
const KEY = 'backend-atlas.biometric.v1';
const EVENT = 'backend-atlas:biometric';

const toB64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const fromB64 = (value) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };

export const biometricEnabled = () => Boolean(read()?.id);

export async function biometricSupported() {
  try {
    return Boolean(window.PublicKeyCredential && window.isSecureContext
      && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}

export async function enableBiometric() {
  const credential = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rp: { name: 'Backend Atlas' },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'backend-atlas-owner', displayName: 'Backend Atlas' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
    timeout: 60000,
  } });
  localStorage.setItem(KEY, JSON.stringify({ id: toB64(credential.rawId), at: Date.now() }));
  window.dispatchEvent(new Event(EVENT));
}

export function disableBiometric() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

export async function verifyBiometric() {
  const saved = read();
  if (!saved?.id) return true;
  await navigator.credentials.get({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    allowCredentials: [{ type: 'public-key', id: fromB64(saved.id), transports: ['internal'] }],
    userVerification: 'required',
    timeout: 60000,
  } });
  return true;
}

export function useBiometric() {
  const [enabled, setEnabled] = useState(biometricEnabled);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    let alive = true;
    biometricSupported().then((ok) => { if (alive) setSupported(ok); });
    const sync = () => setEnabled(biometricEnabled());
    window.addEventListener(EVENT, sync);
    return () => { alive = false; window.removeEventListener(EVENT, sync); };
  }, []);
  return { enabled, supported };
}
