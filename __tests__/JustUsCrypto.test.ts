import nacl from 'tweetnacl';

jest.mock('../src/services/apiClient', () => ({
  __esModule: true,
  default: { put: jest.fn(() => Promise.resolve({ data: { success: true } })), get: jest.fn(), post: jest.fn() },
}));

import apiClient from '../src/services/apiClient';
import {
  base64ToBytes,
  bytesToBase64,
  clearChatKey,
  ensureChatKeyUploaded,
  getMyChatPublicKey,
  loadChatKeyPair,
  openJustUsText,
  sealJustUsText,
  utf8Decode,
  utf8Encode,
} from '../src/services/justUsCrypto';

// The partner's phone, outside this module.
const partner = nacl.box.keyPair();
const partnerPub = bytesToBase64(partner.publicKey);

const partnerSeals = (text: string, myPub: string) => {
  const nonce = nacl.randomBytes(24);
  const c = nacl.box(utf8Encode(text), nonce, base64ToBytes(myPub)!, partner.secretKey);
  return JSON.stringify({ v: 1, n: bytesToBase64(nonce), c: bytesToBase64(c), s: partnerPub, r: myPub });
};
const partnerOpens = (ciphertext: string) => {
  const env = JSON.parse(ciphertext);
  const opened = nacl.box.open(base64ToBytes(env.c)!, base64ToBytes(env.n)!, base64ToBytes(env.s)!, partner.secretKey);
  return opened ? utf8Decode(opened) : null;
};

beforeEach(async () => {
  jest.clearAllMocks();
  await clearChatKey();
});

describe('Just Us encryption', () => {
  it('text and base64 round-trip, including Hindi and emoji', () => {
    const t = 'नमस्ते 👋 Dinner at 8?';
    expect(utf8Decode(utf8Encode(t))).toBe(t);
    const b = nacl.randomBytes(37);
    expect(Array.from(base64ToBytes(bytesToBase64(b))!)).toEqual(Array.from(b));
  });

  it('makes one key, keeps it in the Keychain, and uploads the public half once', async () => {
    await ensureChatKeyUploaded();
    await ensureChatKeyUploaded();
    const pub = getMyChatPublicKey()!;
    expect(apiClient.put).toHaveBeenCalledTimes(1);
    expect(apiClient.put).toHaveBeenCalledWith('chat/key', { publicKey: pub });
    // Secret never goes to the server
    expect(JSON.stringify((apiClient.put as jest.Mock).mock.calls)).not.toContain(
      bytesToBase64((await loadChatKeyPair()).secretKey)
    );
  });

  it('what I send only opens for my partner and me, never as plain text', async () => {
    await loadChatKeyPair();
    const sealed = sealJustUsText('Anniversary plan 🎉', partnerPub);
    expect(sealed).not.toContain('Anniversary');
    expect(partnerOpens(sealed)).toBe('Anniversary plan 🎉');
    expect(openJustUsText(sealed)).toBe('Anniversary plan 🎉');

    // A third phone cannot open it
    const stranger = nacl.box.keyPair();
    const env = JSON.parse(sealed);
    expect(
      nacl.box.open(base64ToBytes(env.c)!, base64ToBytes(env.n)!, base64ToBytes(env.s)!, stranger.secretKey)
    ).toBeNull();
  });

  it('opens what my partner sends', async () => {
    await loadChatKeyPair();
    expect(openJustUsText(partnerSeals('Booked the table', getMyChatPublicKey()!))).toBe('Booked the table');
  });

  it('after a new key (logout/reinstall) old messages do not open, and nothing crashes', async () => {
    await loadChatKeyPair();
    const old = partnerSeals('old secret', getMyChatPublicKey()!);
    await clearChatKey();
    await loadChatKeyPair();
    expect(openJustUsText(old)).toBeNull();
    expect(openJustUsText('bm90IGFuIGVudmVsb3Bl')).toBeNull();
  });
});
