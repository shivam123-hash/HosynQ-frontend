jest.mock('../src/services/apiClient', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import apiClient from '../src/services/apiClient';
import familyServices, { normalizeJoinRequest } from '../src/services/familyServices';
import { store } from '../src/redux/store';
import {
  approveJoinRequestThunk,
  fetchJoinRequestsThunk,
  setPendingRequests,
} from '../src/redux/features/family/familySlice';
import { JoinRequestsModal } from '../src/screens/mainScreens/familyPulse/JoinRequestsModal';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// As GET family/requests answers (family-join-requests.service.ts getPendingRequests).
const backendRequest = {
  requestId: 'req-1',
  user: {
    id: 'user-1',
    fullName: 'Kabir Mehta',
    phoneNumber: '+91 98••• ••210',
    avatarUrl: null,
    avatarColor: '#4B244A',
  },
  message: 'Hi, I am Rohan’s cousin',
  isUnknownNumber: false,
  status: 'PENDING',
  requestedAt: '2026-12-17T08:00:00.000Z',
};

const render = async (element: React.ReactElement) => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider initialMetrics={initialMetrics}>{element}</SafeAreaProvider>
      </Provider>
    );
  });
  return renderer!;
};

const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => t.props.children);

describe('Join requests show who asked', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    store.dispatch(setPendingRequests([]));
  });

  it('flattens the backend item: id, name, phone, colour, time', () => {
    expect(normalizeJoinRequest(backendRequest)).toEqual({
      id: 'req-1',
      userId: 'user-1',
      fullName: 'Kabir Mehta',
      avatarUrl: null,
      avatarColor: '#4B244A',
      phoneNumber: '+91 98••• ••210',
      message: 'Hi, I am Rohan’s cousin',
      createdAt: '2026-12-17T08:00:00.000Z',
      isUnknownNumber: false,
    });
  });

  it('getPendingRequests returns flattened items', async () => {
    (apiClient.get as jest.Mock).mockResolvedValueOnce({
      data: { success: true, familyId: 'fam', requests: [backendRequest] },
    });
    const res = await familyServices.getPendingRequests();
    expect(res.requests[0].id).toBe('req-1');
    expect(res.requests[0].fullName).toBe('Kabir Mehta');
  });

  it('the card shows the applicant name and no "unknown" warning', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({
      data: { success: true, requests: [backendRequest] },
    });
    const r = await render(<JoinRequestsModal visible onClose={jest.fn()} />);
    const t = texts(r);
    expect(t).toContain('Kabir Mehta');
    expect(t).not.toContain('Unknown Applicant');
    expect(
      t.some((x) => typeof x === 'string' && x.includes("We don't recognise this number"))
    ).toBe(false);
  });

  it('a request with no name is "Unknown number" with a warning, and no "No phone provided"', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({
      data: {
        success: true,
        requests: [
          { ...backendRequest, user: { ...backendRequest.user, fullName: null, phoneNumber: null }, isUnknownNumber: true },
        ],
      },
    });
    const r = await render(<JoinRequestsModal visible onClose={jest.fn()} />);
    const t = texts(r);
    expect(t).toContain('Unknown number');
    expect(t.some((x) => typeof x === 'string' && x.includes('No phone provided'))).toBe(false);
    expect(
      t.some((x) => typeof x === 'string' && x.includes("We don't recognise this number"))
    ).toBe(true);
  });

  it('no requests shows "All caught up", never sample people', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({ data: { success: true, requests: [] } });
    const r = await render(<JoinRequestsModal visible onClose={jest.fn()} />);
    const t = texts(r);
    expect(t).toContain('All caught up!');
    expect(t).not.toContain('Meera Sharma');
  });
});

describe('Approving a request', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    store.dispatch(setPendingRequests([]));
  });

  it('removes it from the list', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({
      data: { success: true, requests: [backendRequest] },
    });
    (apiClient.patch as jest.Mock).mockResolvedValue({
      data: { success: true, message: 'ok', member: { memberId: 'm', fullName: 'Kabir', role: 'ADULT_MEMBER' } },
    });
    await store.dispatch(fetchJoinRequestsThunk());
    expect(store.getState().family.pendingRequests).toHaveLength(1);
    await store.dispatch(approveJoinRequestThunk({ requestId: 'req-1', role: 'ADULT_MEMBER' }));
    expect(store.getState().family.pendingRequests).toHaveLength(0);
  });

  it('goes back to Members after approving', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    (apiClient.get as jest.Mock).mockResolvedValue({
      data: { success: true, requests: [backendRequest] },
    });
    (apiClient.patch as jest.Mock).mockResolvedValue({
      data: { success: true, message: 'ok', member: { memberId: 'm', fullName: 'Kabir', role: 'ADULT_MEMBER' } },
    });
    const onClose = jest.fn();
    const r = await render(<JoinRequestsModal visible onClose={onClose} />);
    const approve = r.root
      .findAllByType(TouchableOpacity)
      .find((b) => b.props.accessibilityLabel === 'Approve Kabir Mehta');
    expect(approve).toBeDefined();
    await ReactTestRenderer.act(async () => {
      await approve!.props.onPress();
    });
    expect(onClose).toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith('Request Approved', expect.stringContaining('Kabir Mehta'));
    alertSpy.mockRestore();
  });
});
