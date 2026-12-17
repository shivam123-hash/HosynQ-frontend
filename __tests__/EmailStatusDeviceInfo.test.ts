jest.mock('../src/services/apiClient', () => ({
  __esModule: true,
  default: { get: jest.fn(() => Promise.resolve({ data: { status: 'pending' } })), post: jest.fn(), put: jest.fn() },
}));

import apiClient from '../src/services/apiClient';
import authServices from '../src/services/authServices';
import { getDeviceInfo } from '../src/units/DeviceInfo';

describe('Email sign-in names the phone', () => {
  it('the status poll (where the email session is created) sends this phone as deviceInfo', async () => {
    await authServices.getEmailStatus('11111111-1111-4111-8111-111111111111');
    expect(apiClient.get).toHaveBeenCalledWith(
      'auth/email/status/11111111-1111-4111-8111-111111111111',
      { params: { deviceInfo: getDeviceInfo() } },
    );
    expect(getDeviceInfo()).toBeTruthy();
  });
});
