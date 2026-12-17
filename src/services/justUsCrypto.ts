import nacl from 'tweetnacl';
import * as Keychain from 'react-native-keychain';
import apiClient from './apiClient';
import API_ROUTES from '../redux/endPoints/endPoints';

/**
 * Just Us end-to-end encryption.
 *
 * Each phone makes one X25519 key pair. The secret half stays in the Keychain/Keystore;
 * the public half goes to the server (PUT /chat/key) so the partner can seal messages for us.
 * A message is sealed with NaCl box (X25519 + XSalsa20-Poly1305) between my secret key and
 * the partner's public key, so only the two phones can open it, never the server.
 *
 * The envelope also names both public keys, so a message still opens on my phone after the
 * partner changes theirs. If my own key is lost (reinstall, logout), older messages cannot be
 * opened on this phone.
 */

const KEY_SERVICE = 'hosynq.justus.chatkey';
const KEY_USERNAME = 'justus';
const ENVELOPE_VERSION = 1;
/** Longest Just Us message; keeps the sealed envelope under the server's 16000 limit. */
export const JUST_US_MAX_LENGTH = 2000;

export interface JustUsEnvelope {
  v: number;
  /** nonce */
  n: string;
  /** sealed bytes */
  c: string;
  /** sender's public key */
  s: string;
  /** recipient's public key */
  r: string;
}

// ---------- bytes <-> text ----------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP: Record<string, number> = {};
for (let i = 0; i < B64.length; i++) B64_LOOKUP[B64[i]] = i;

export const bytesToBase64 = (bytes: Uint8Array): string => {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + '==';
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + '=';
  }
  return out;
};

export const base64ToBytes = (input: string): Uint8Array | null => {
  const clean = input.replace(/=+$/, '');
  if (clean.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let o = 0;
  for (let i = 0; i < clean.length; i++) {
    const v = B64_LOOKUP[clean[i]];
    if (v === undefined) return null;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buffer >> bits) & 0xff;
    }
  }
  return out;
};

export const utf8Encode = (text: string): Uint8Array => {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const low = text.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
        i++;
      }
    }
    if (code < 0x80) out.push(code);
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    else if (code < 0x10000)
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    else
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 63),
        0x80 | ((code >> 6) & 63),
        0x80 | (code & 63)
      );
  }
  return new Uint8Array(out);
};

export const utf8Decode = (bytes: Uint8Array): string => {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    let code: number;
    if (b < 0x80) code = b;
    else if (b < 0xe0) code = ((b & 31) << 6) | (bytes[i++] & 63);
    else if (b < 0xf0) code = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    else
      code =
        ((b & 7) << 18) |
        ((bytes[i++] & 63) << 12) |
        ((bytes[i++] & 63) << 6) |
        (bytes[i++] & 63);
    if (code >= 0x10000) {
      code -= 0x10000;
      out += String.fromCharCode(0xd800 + (code >> 10), 0xdc00 + (code & 1023));
    } else {
      out += String.fromCharCode(code);
    }
  }
  return out;
};

// ---------- my key pair ----------

let cachedKeyPair: nacl.BoxKeyPair | null = null;
let loadingKeyPair: Promise<nacl.BoxKeyPair> | null = null;
let uploadedPublicKey: string | null = null;
let uploading: Promise<boolean> | null = null;
// Bumped on logout: a key load still running for the old user must not land afterwards.
let keyGeneration = 0;
// Last time a message showed the partner sealed for a key that is not mine.
let lastResyncAt = 0;
const RESYNC_GAP_MS = 30 * 1000;
const UPLOAD_TRIES = 3;
const KEYCHAIN_TRIES = 3;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Reads the stored secret key. A failed read is tried again, and an empty answer is
 * checked twice, so a slow or flaky Keystore never makes us think there is no key.
 * Throws when the Keychain cannot be read at all: a new key is then NOT made, because
 * that would silently replace this phone's key and the partner's messages would stop opening.
 */
const readStoredSecret = async (): Promise<Uint8Array | null> => {
  let emptyAnswers = 0;
  for (let attempt = 0; attempt < KEYCHAIN_TRIES; attempt++) {
    try {
      const stored = await Keychain.getGenericPassword({ service: KEY_SERVICE });
      if (stored) {
        const secret = base64ToBytes(stored.password);
        // A damaged entry cannot be used; a fresh key replaces it.
        return secret && secret.length === nacl.box.secretKeyLength ? secret : null;
      }
      emptyAnswers += 1;
      if (emptyAnswers >= 2) return null;
    } catch {
      // Keystore busy or locked: try again below.
    }
    if (attempt < KEYCHAIN_TRIES - 1) await wait(150 * (attempt + 1));
  }
  if (emptyAnswers > 0) return null;
  throw new Error('Your Just Us key could not be read on this phone.');
};
const openedCache = new Map<string, string | null>();
const keyListeners = new Set<() => void>();

/** Screens re-render when the key finishes loading, so sealed messages open. */
export const onChatKeyReady = (listener: () => void): (() => void) => {
  keyListeners.add(listener);
  return () => {
    keyListeners.delete(listener);
  };
};

/** This phone's key pair if already loaded (no Keychain read). */
export const getCachedChatKeyPair = (): nacl.BoxKeyPair | null => cachedKeyPair;

export const getMyChatPublicKey = (): string | null =>
  cachedKeyPair ? bytesToBase64(cachedKeyPair.publicKey) : null;

/** Reads the key pair from the Keychain, or makes and stores one the first time. */
export const loadChatKeyPair = (): Promise<nacl.BoxKeyPair> => {
  if (cachedKeyPair) return Promise.resolve(cachedKeyPair);
  if (loadingKeyPair) return loadingKeyPair;
  const generation = keyGeneration;
  loadingKeyPair = (async () => {
    try {
      const secret = await readStoredSecret();
      let pair: nacl.BoxKeyPair;
      if (secret) {
        pair = nacl.box.keyPair.fromSecretKey(secret);
      } else {
        pair = nacl.box.keyPair();
        if (generation !== keyGeneration) throw new Error('Signed out while loading the key.');
        await Keychain.setGenericPassword(KEY_USERNAME, bytesToBase64(pair.secretKey), {
          service: KEY_SERVICE,
          accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
        });
      }
      // Logged out meanwhile: the old user's key must not become the new user's.
      if (generation !== keyGeneration) throw new Error('Signed out while loading the key.');
      cachedKeyPair = pair;
      openedCache.clear();
      keyListeners.forEach((l) => l());
      return pair;
    } finally {
      loadingKeyPair = null;
    }
  })();
  return loadingKeyPair;
};

/**
 * Makes sure the server has this phone's public key, so the partner can write to us.
 * Normally sent once per app session. `force` sends it again (a Just Us chat opening, or a
 * message that shows the partner has an old key of mine). A failed send is retried.
 * Resolves true when the server has the key. Safe to call from several screens.
 */
export const ensureChatKeyUploaded = (
  options: { force?: boolean } = {},
): Promise<boolean> => {
  if (uploading) return uploading;
  uploading = (async () => {
    try {
      const pair = await loadChatKeyPair();
      const publicKey = bytesToBase64(pair.publicKey);
      if (!options.force && uploadedPublicKey === publicKey) return true;
      for (let attempt = 0; attempt < UPLOAD_TRIES; attempt++) {
        try {
          await apiClient.put(API_ROUTES.CHAT_KEY, { publicKey });
          uploadedPublicKey = publicKey;
          return true;
        } catch {
          if (attempt < UPLOAD_TRIES - 1) await wait(800 * (attempt + 1));
        }
      }
      return false;
    } catch {
      return false;
    } finally {
      uploading = null;
    }
  })();
  return uploading;
};

/**
 * A message reached this phone sealed for a key that is not this phone's: the server
 * had an old key of mine. Send mine again (at most every 30 seconds) so the next ones open.
 */
const resyncMyKey = () => {
  const now = Date.now();
  if (now - lastResyncAt < RESYNC_GAP_MS) return;
  lastResyncAt = now;
  ensureChatKeyUploaded({ force: true });
};

/** Logout: the next person to sign in on this phone gets a key of their own. */
export const clearChatKey = async (): Promise<void> => {
  keyGeneration += 1;
  lastResyncAt = 0;
  cachedKeyPair = null;
  loadingKeyPair = null;
  uploadedPublicKey = null;
  openedCache.clear();
  try {
    await Keychain.resetGenericPassword({ service: KEY_SERVICE });
  } catch {
    // Nothing stored.
  }
};

// ---------- seal / open ----------

/** Seals text for the partner. Needs my key loaded and the partner's public key. */
export const sealJustUsText = (text: string, partnerPublicKey: string): string => {
  const pair = cachedKeyPair;
  if (!pair) throw new Error('Your Just Us key is not ready yet.');
  const theirs = base64ToBytes(partnerPublicKey);
  if (!theirs || theirs.length !== nacl.box.publicKeyLength) {
    throw new Error('Partner key is not valid.');
  }
  const nonce = nacl.randomBytes(nacl.box.nonceLength);
  const sealed = nacl.box(utf8Encode(text), nonce, theirs, pair.secretKey);
  const envelope: JustUsEnvelope = {
    v: ENVELOPE_VERSION,
    n: bytesToBase64(nonce),
    c: bytesToBase64(sealed),
    s: bytesToBase64(pair.publicKey),
    r: partnerPublicKey,
  };
  return JSON.stringify(envelope);
};

/**
 * Opens a sealed message on this phone. Works for messages I sent and ones I received.
 * Returns null when it cannot be opened here (my key changed, or not a v1 envelope).
 */
export const openJustUsText = (ciphertext?: string | null): string | null => {
  if (!ciphertext) return null;
  const pair = cachedKeyPair;
  if (!pair) return null;
  if (openedCache.has(ciphertext)) return openedCache.get(ciphertext) ?? null;

  let result: string | null = null;
  try {
    const env = JSON.parse(ciphertext) as JustUsEnvelope;
    if (env?.v === ENVELOPE_VERSION) {
      const mine = bytesToBase64(pair.publicKey);
      // Sealed by the partner for a key that is not this phone's: the server has an old key.
      if (env.s !== mine && env.r && env.r !== mine) resyncMyKey();
      // The other side is whichever key is not mine.
      const other = env.s === mine ? env.r : env.s;
      const otherKey = other ? base64ToBytes(other) : null;
      const nonce = base64ToBytes(env.n);
      const sealed = base64ToBytes(env.c);
      if (otherKey && nonce && sealed) {
        const opened = nacl.box.open(sealed, nonce, otherKey, pair.secretKey);
        result = opened ? utf8Decode(opened) : null;
      }
    }
  } catch {
    result = null;
  }
  openedCache.set(ciphertext, result);
  return result;
};

/** The key that sealed a message (the sender's), or null for anything that is not an envelope. */
export const senderKeyOf = (ciphertext?: string | null): string | null => {
  if (!ciphertext) return null;
  try {
    const env = JSON.parse(ciphertext) as JustUsEnvelope;
    return env?.v === ENVELOPE_VERSION && typeof env.s === 'string' ? env.s : null;
  } catch {
    return null;
  }
};

/** The partner's public key, whichever shape the thread/partner object carries it in. */
export const partnerPublicKeyOf = (partner: any): string | null =>
  partner?.publicKey || partner?.user?.chatPublicKey || partner?.chatPublicKey || null;
