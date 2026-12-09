const mockSignIn = jest.fn();
const mockGetTokens = jest.fn();

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn().mockResolvedValue(true),
    signIn: (...args: any[]) => mockSignIn(...args),
    getTokens: (...args: any[]) => mockGetTokens(...args),
    signOut: jest.fn(),
  },
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    IN_PROGRESS: 'IN_PROGRESS',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
}));

import { signInWithGoogle } from '../src/services/googleAuthService';

describe('signInWithGoogle', () => {
  beforeEach(() => {
    mockSignIn.mockReset();
    mockGetTokens.mockReset();
  });

  it('closing the Google sheet is a cancel, not an error (v13+ resolves type "cancelled")', async () => {
    mockSignIn.mockResolvedValue({ type: 'cancelled', data: null });
    const res = await signInWithGoogle();
    expect(res).toMatchObject({ success: false, cancelled: true });
  });

  it('older versions that throw SIGN_IN_CANCELLED are still a cancel', async () => {
    mockSignIn.mockRejectedValue({ code: 'SIGN_IN_CANCELLED' });
    const res = await signInWithGoogle();
    expect(res).toMatchObject({ success: false, cancelled: true });
  });

  it('returns the idToken on success', async () => {
    mockSignIn.mockResolvedValue({
      type: 'success',
      data: { user: { name: 'Arti' }, idToken: 'tok-1', serverAuthCode: null },
    });
    const res = await signInWithGoogle();
    expect(res).toMatchObject({ success: true, idToken: 'tok-1', user: { name: 'Arti' } });
  });

  it('signed in but no token anywhere is a real failure (not a silent success)', async () => {
    mockSignIn.mockResolvedValue({ type: 'success', data: { user: { name: 'Arti' }, idToken: null } });
    mockGetTokens.mockRejectedValue(new Error('no user'));
    const res = await signInWithGoogle();
    expect(res.success).toBe(false);
    expect(res.cancelled).toBeFalsy();
    expect(res.error).toMatch(/Google account/);
  });
});
