import React from 'react';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import {
  EmailVerifyField,
  PhoneVerifyField,
} from '../src/screens/completeProfileScreens/components/ContactVerifyFields';
import { authServices } from '../src/services';

let mockUser: any = null;
const mockDispatch = jest.fn((action: any) => ({
  unwrap: () => Promise.resolve(mockUser),
  action,
}));

jest.mock('../src/redux', () => ({
  useAppDispatch: () => mockDispatch,
  useAppSelector: (selector: any) => selector({ auth: { user: mockUser } }),
}));

jest.mock('../src/redux/features/mobileFlow/authSlice', () => ({
  getProfile: () => ({ type: 'auth/getProfile' }),
}));

jest.mock('../src/services', () => ({
  authServices: {
    attachPhone: jest.fn(),
    verifyAttachedPhoneOtp: jest.fn(),
    attachEmail: jest.fn(),
    getEmailStatus: jest.fn(),
    consumeEmailLink: jest.fn(),
  },
}));

const services = authServices as jest.Mocked<typeof authServices>;

let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockUser = null;
});

afterEach(() => {
  ReactTestRenderer.act(() => renderer?.unmount());
  renderer = undefined;
  jest.useRealTimers();
});

/** Renders a field whose value lives in a parent, like the real form. */
const mount = (Field: React.FC<any>, initial = '') => {
  const Host = () => {
    const [value, setValue] = React.useState(initial);
    return <Field value={value} onChangeText={setValue} />;
  };
  ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<Host />);
  });
  return renderer!.root;
};

const button = (root: ReactTestRenderer.ReactTestInstance, label: string) =>
  root
    .findAllByType(TouchableOpacity)
    .find((b) => b.findAllByType(Text).some((t) => t.props.children === label))!;

const texts = (root: ReactTestRenderer.ReactTestInstance) =>
  root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

const flush = async () => {
  await ReactTestRenderer.act(async () => {
    await Promise.resolve();
  });
};

describe('PhoneVerifyField', () => {
  test('attaches the phone, fills the dev OTP, and verifies it', async () => {
    services.attachPhone.mockResolvedValue({
      success: true,
      message: 'sent',
      verificationId: 'ver-1',
      phoneNumber: '+919876543210',
      otp: '123456',
    });
    services.verifyAttachedPhoneOtp.mockResolvedValue({ success: true, message: 'ok' });

    const root = mount(PhoneVerifyField);
    ReactTestRenderer.act(() =>
      root.findAllByType(TextInput)[0].props.onChangeText('9876543210'),
    );

    await ReactTestRenderer.act(async () => button(root, 'Verify').props.onPress());
    expect(services.attachPhone).toHaveBeenCalledWith({ phoneNumber: '+919876543210' });

    const otpInput = root.findAllByType(TextInput)[1];
    expect(otpInput.props.value).toBe('123456');

    await ReactTestRenderer.act(async () => button(root, 'Confirm').props.onPress());
    expect(services.verifyAttachedPhoneOtp).toHaveBeenCalledWith({
      verificationId: 'ver-1',
      otp: '123456',
    });
    expect(texts(root)).toContain('Verified');
  });

  test('Verify stays off until the number is valid, Clear empties the input', () => {
    const root = mount(PhoneVerifyField);
    ReactTestRenderer.act(() => root.findAllByType(TextInput)[0].props.onChangeText('98765'));
    expect(button(root, 'Verify').props.disabled).toBe(true);

    ReactTestRenderer.act(() => button(root, 'Clear').props.onPress());
    expect(root.findAllByType(TextInput)[0].props.value).toBe('');
  });

  test('shows Verified for the number already verified on the account', () => {
    mockUser = { phoneNumber: '+919876543210', phoneVerifiedAt: '2026-01-01' };
    const root = mount(PhoneVerifyField, '9876543210');
    expect(texts(root)).toContain('Verified');
  });
});

describe('EmailVerifyField', () => {
  test('sends the attach link and polls until verified', async () => {
    services.attachEmail.mockResolvedValue({
      verificationId: 'email-ver-1',
      email: 'a@b.com',
    });
    services.getEmailStatus
      .mockResolvedValueOnce({ status: 'pending', email: 'a@b.com' })
      .mockResolvedValueOnce({ status: 'verified', email: 'a@b.com' });

    const root = mount(EmailVerifyField, 'a@b.com');
    await ReactTestRenderer.act(async () => button(root, 'Verify').props.onPress());
    expect(services.attachEmail).toHaveBeenCalledWith({ email: 'a@b.com' });
    expect(texts(root).some((t) => t.includes('We sent a link to a@b.com'))).toBe(true);

    ReactTestRenderer.act(() => jest.advanceTimersByTime(3000));
    await flush();
    expect(texts(root)).not.toContain('Verified');

    ReactTestRenderer.act(() => jest.advanceTimersByTime(3000));
    await flush();
    expect(services.getEmailStatus).toHaveBeenCalledWith('email-ver-1');
    expect(texts(root)).toContain('Verified');
  });

  test('editing the email stops the pending check', async () => {
    services.attachEmail.mockResolvedValue({ verificationId: 'email-ver-2' });
    const root = mount(EmailVerifyField, 'a@b.com');
    await ReactTestRenderer.act(async () => button(root, 'Verify').props.onPress());

    ReactTestRenderer.act(() => root.findByType(TextInput).props.onChangeText('c@d.com'));
    ReactTestRenderer.act(() => jest.advanceTimersByTime(9000));
    await flush();
    expect(services.getEmailStatus).not.toHaveBeenCalled();
  });
});
