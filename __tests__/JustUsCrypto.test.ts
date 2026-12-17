import nacl from 'tweetnacl';

jest.mock('../src/services/apiClient', () => ({
  __esModule: true,
  default: { put: jest.fn(() => Promise.resolve({ data: { success: true } })), get: jest.fn(), post: jest.fn() },
}));

import apiClient from '../src/services/apiClient';
import * as Keychain from 'react-native-keychain';
import {
  base64ToBytes,
  bytesToBase64,
  clearChatKey,
  ensureChatKeyUploaded,
  getMyChatPublicKey,
  loadChatKeyPair,
  openJustUsText,
  sealJustUsText,
  senderKeyOf,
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

  it('a flaky Keychain read keeps the same key instead of silently making a new one', async () => {
    await loadChatKeyPair();
    const before = getMyChatPublicKey();
    await clearChatKey();
    // Put the same secret back, as if the app restarted with it stored.
    const pair = nacl.box.keyPair();
    await (Keychain.setGenericPassword as jest.Mock)('justus', bytesToBase64(pair.secretKey), {
      service: 'hosynq.justus.chatkey',
    });
    (Keychain.getGenericPassword as jest.Mock).mockRejectedValueOnce(new Error('Keystore busy'));
    (Keychain.setGenericPassword as jest.Mock).mockClear();

    await loadChatKeyPair();
    expect(getMyChatPublicKey()).toBe(bytesToBase64(pair.publicKey));
    expect(getMyChatPublicKey()).not.toBe(before);
    expect(Keychain.setGenericPassword).not.toHaveBeenCalled();
  });

  it('when the Keychain cannot be read at all, no new key replaces the stored one', async () => {
    (Keychain.getGenericPassword as jest.Mock).mockRejectedValue(new Error('Keystore locked'));
    (Keychain.setGenericPassword as jest.Mock).mockClear();
    await expect(loadChatKeyPair()).rejects.toThrow();
    expect(Keychain.setGenericPassword).not.toHaveBeenCalled();
    expect(await ensureChatKeyUploaded()).toBe(false);
    expect(apiClient.put).not.toHaveBeenCalled();
    (Keychain.getGenericPassword as jest.Mock).mockReset();
    (Keychain.getGenericPassword as jest.Mock).mockImplementation(async () => false);
  });

  it('a failed key upload is retried until the server has it', async () => {
    (Keychain as any).__reset();
    (Keychain.getGenericPassword as jest.Mock).mockReset();
    const store = new Map();
    (Keychain.getGenericPassword as jest.Mock).mockImplementation(async (o: any) => store.get(o.service) || false);
    (Keychain.setGenericPassword as jest.Mock).mockImplementation(async (u: string, pw: string, o: any) => {
      store.set(o.service, { username: u, password: pw });
      return {};
    });
    (apiClient.put as jest.Mock)
      .mockRejectedValueOnce(new Error('401'))
      .mockResolvedValueOnce({ data: { success: true } });

    expect(await ensureChatKeyUploaded()).toBe(true);
    expect(apiClient.put).toHaveBeenCalledTimes(2);
    expect(apiClient.put).toHaveBeenLastCalledWith('chat/key', { publicKey: getMyChatPublicKey() });
  });

  it('opening Just Us sends the key again (force), even if it was sent this session', async () => {
    await ensureChatKeyUploaded();
    await ensureChatKeyUploaded({ force: true });
    expect(apiClient.put).toHaveBeenCalledTimes(2);
  });

  it('a message sealed for an old key of mine sends my current key to the server again', async () => {
    await ensureChatKeyUploaded();
    (apiClient.put as jest.Mock).mockClear();
    const oldMine = bytesToBase64(nacl.box.keyPair().publicKey);
    // The partner still had my old phone's key.
    expect(openJustUsText(partnerSeals('for the old phone', oldMine))).toBeNull();
    await new Promise<void>((r) => setTimeout(r, 0));
    expect(apiClient.put).toHaveBeenCalledWith('chat/key', { publicKey: getMyChatPublicKey() });
  });

  it("logging out while the key is loading never hands the old user's key to the next one", async () => {
    const loading = loadChatKeyPair();
    await clearChatKey();
    await expect(loading).rejects.toThrow();
    expect(getMyChatPublicKey()).toBeNull();
  });

  it('reads the sender key from an envelope', () => {
    expect(senderKeyOf(partnerSeals('hi', partnerPub))).toBe(partnerPub);
    expect(senderKeyOf('not json')).toBeNull();
    expect(senderKeyOf(null)).toBeNull();
  });
});
