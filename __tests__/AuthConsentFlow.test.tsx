jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
}));

jest.mock('../src/screens/authScreens', () => {
  const mockStub = (name: string) => {
    const C = () => null;
    C.displayName = name;
    return C;
  };
  return {
    AuthCreateAccountScreen: mockStub('AuthCreateAccountScreen'),
    MobileNumberScreen: mockStub('MobileNumberScreen'),
    BeforeAccountSetupScreen: mockStub('BeforeAccountSetupScreen'),
    OtpScreen: mockStub('OtpScreen'),
    TooManyAttemptsScreen: mockStub('TooManyAttemptsScreen'),
    EmailScreen: mockStub('EmailScreen'),
    CheckEmailScreen: mockStub('CheckEmailScreen'),
    AddMobileNumberScreen: mockStub('AddMobileNumberScreen'),
  };
});

jest.mock('../src/services/apiClient', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(() => Promise.resolve({ data: { success: true } })),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  },
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Provider } from 'react-redux';
import { store } from '../src/redux/store';
import apiClient from '../src/services/apiClient';
import { authServices } from '../src/services';
import { __authWrappersForTests } from '../src/navigation/AuthNavigator';
import {
  MobileNumberScreen,
  BeforeAccountSetupScreen,
  EmailScreen,
} from '../src/screens/authScreens';

const { MobileNumberWrapper, BeforeAccountSetupWrapper, EmailWrapper } = __authWrappersForTests;

const makeNav = () => ({
  navigate: jest.fn(),
  replace: jest.fn(),
  popTo: jest.fn(),
  goBack: jest.fn(),
  canGoBack: () => true,
});

const render = async (el: React.ReactElement) => {
  let r: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(<Provider store={store}>{el}</Provider>);
  });
  return r!;
};

const VID = '6aef3a03-7668-41de-bae4-e3d554af9980';

afterEach(() => jest.clearAllMocks());

describe('Phone: consent only for a new number (send-otp isNewUser)', () => {
  const otpReply = { phoneNumber: '+919876543210', verificationId: VID, otp: '123456', resendCooldownSeconds: 60 };

  it('new number → Agree and continue first', async () => {
    const nav = makeNav();
    const r = await render(<MobileNumberWrapper navigation={nav as any} route={{} as any} />);
    r.root.findByType(MobileNumberScreen as any).props.onGetOtp({ ...otpReply, isNewUser: true });
    expect(nav.navigate).toHaveBeenCalledWith('BeforeAccountSetup', expect.objectContaining({ flow: 'mobile', verificationId: VID }));
  });

  it('returning number → straight to the OTP screen', async () => {
    const nav = makeNav();
    const r = await render(<MobileNumberWrapper navigation={nav as any} route={{} as any} />);
    r.root.findByType(MobileNumberScreen as any).props.onGetOtp({ ...otpReply, isNewUser: false });
    expect(nav.navigate).toHaveBeenCalledWith('Otp', expect.objectContaining({ verificationId: VID, consentAccepted: false }));
    expect(nav.navigate).not.toHaveBeenCalledWith('BeforeAccountSetup', expect.anything());
  });
});

describe('Email: link first, consent after (send-link isNewUser → POST auth/email/consent)', () => {
  const linkReply = { email: 'a@b.com', verificationId: VID, resendCooldownSeconds: 60 };

  it('new address → consent screen with the verificationId', async () => {
    const nav = makeNav();
    const r = await render(<EmailWrapper navigation={nav as any} route={{ params: undefined } as any} />);
    await ReactTestRenderer.act(async () =>
      r.root.findByType(EmailScreen as any).props.onSendLink({ ...linkReply, isNewUser: true })
    );
    expect(nav.navigate).toHaveBeenCalledWith('BeforeAccountSetup', expect.objectContaining({ flow: 'email', email: 'a@b.com', verificationId: VID }));
  });

  it('returning address → Check your email, no consent', async () => {
    const nav = makeNav();
    const r = await render(<EmailWrapper navigation={nav as any} route={{ params: undefined } as any} />);
    await ReactTestRenderer.act(async () =>
      r.root.findByType(EmailScreen as any).props.onSendLink({ ...linkReply, isNewUser: false })
    );
    expect(nav.navigate).toHaveBeenCalledWith('CheckEmail', expect.objectContaining({ verificationId: VID }));
    expect(apiClient.post).not.toHaveBeenCalledWith('auth/email/consent', expect.anything());
  });

  it('came back to fix the address after agreeing → consent recorded silently, no second screen', async () => {
    const nav = makeNav();
    const r = await render(<EmailWrapper navigation={nav as any} route={{ params: { consentAccepted: true } } as any} />);
    await ReactTestRenderer.act(async () =>
      r.root.findByType(EmailScreen as any).props.onSendLink({ ...linkReply, isNewUser: true })
    );
    expect(apiClient.post).toHaveBeenCalledWith('auth/email/consent', { verificationId: VID });
    expect(nav.navigate).toHaveBeenCalledWith('CheckEmail', expect.objectContaining({ verificationId: VID }));
  });

  it('"Agree and continue" posts the verificationId to auth/email/consent, then Check your email', async () => {
    const nav = makeNav();
    const r = await render(
      <BeforeAccountSetupWrapper
        navigation={nav as any}
        route={{ params: { flow: 'email', email: 'a@b.com', verificationId: VID, resendCooldownSeconds: 60 } } as any}
      />
    );
    await ReactTestRenderer.act(async () =>
      r.root.findByType(BeforeAccountSetupScreen as any).props.onAgreeAndContinue(true)
    );
    expect(apiClient.post).toHaveBeenCalledWith('auth/email/consent', { verificationId: VID });
    expect(apiClient.post).not.toHaveBeenCalledWith('auth/email/send-link', expect.anything());
    expect(nav.replace).toHaveBeenCalledWith('CheckEmail', expect.objectContaining({ email: 'a@b.com', verificationId: VID }));
  });

  it('send-link no longer carries consentAccepted', async () => {
    await authServices.sendEmailLink({ email: 'a@b.com', deviceInfo: 'Pixel 8' });
    expect(apiClient.post).toHaveBeenCalledWith('auth/email/send-link', { email: 'a@b.com', deviceInfo: 'Pixel 8' });
  });
});
