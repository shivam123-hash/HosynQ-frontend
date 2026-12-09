import React from 'react';
import { NativeModules, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../src/units/AppLockService', () => ({
  __esModule: true,
  default: {
    getMethod: jest.fn(),
    hasPattern: jest.fn(() => Promise.resolve(false)),
    getFailedAttempts: jest.fn(() => Promise.resolve(0)),
    consumeSkipNextLock: jest.fn(() => false),
  },
  APP_LOCK_GRACE_MS: 60000,
  PATTERN_MAX_ATTEMPTS: 5,
}));
jest.mock('../src/units/BiometricService', () => ({
  __esModule: true,
  default: {
    authenticate: jest.fn(() => new Promise(() => {})),
    checkEnrollment: jest.fn(() => Promise.resolve('enrolled')),
  },
}));
jest.mock('../src/services/sessionManager', () => ({ signOut: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import {
  __resetSplashVideoForTests,
  hideSplashVideo,
  playSplashVideo,
} from '../src/components/VideoSplashScreen';
import { AppLockGate } from '../src/components/AppLockGate';

describe('video splash controller', () => {
  afterEach(() => {
    delete (NativeModules as any).HosynQSplashVideo;
    __resetSplashVideoForTests();
    jest.useRealTimers();
  });

  it('resolves when the native video finishes and hides it once', async () => {
    let finish: (v: boolean) => void = () => {};
    const hide = jest.fn();
    (NativeModules as any).HosynQSplashVideo = {
      play: jest.fn(() => new Promise<boolean>((r) => (finish = r))),
      hide,
    };
    const done = jest.fn();
    const p = playSplashVideo().then(done);
    // Same promise on a second call: the video is only started once.
    playSplashVideo();
    expect(NativeModules.HosynQSplashVideo.play).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();

    finish(true);
    await p;
    expect(done).toHaveBeenCalled();
    // Finishing does not hide the last frame by itself.
    expect(hide).not.toHaveBeenCalled();

    hideSplashVideo();
    hideSplashVideo();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('falls back quickly when the native module is missing', async () => {
    jest.useFakeTimers();
    const done = jest.fn();
    playSplashVideo().then(done);
    jest.advanceTimersByTime(300);
    await Promise.resolve();
    await Promise.resolve();
    expect(done).toHaveBeenCalled();
    expect(() => hideSplashVideo()).not.toThrow();
  });

  it('gives up after the safety timeout if playback stalls', async () => {
    jest.useFakeTimers();
    (NativeModules as any).HosynQSplashVideo = {
      play: jest.fn(() => new Promise(() => {})),
      hide: jest.fn(),
    };
    const done = jest.fn();
    playSplashVideo().then(done);
    jest.advanceTimersByTime(7999);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(done).toHaveBeenCalled();
  });
});

describe('AppLockGate deferLockScreen', () => {
  it('shows a cover while the video plays, then the lock screen', () => {
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <AppLockGate initialLockMethod="pattern" deferLockScreen>
          <Text>home</Text>
        </AppLockGate>,
      );
    });
    const byId = (id: string) =>
      tree!.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
    expect(byId('app-lock-cover')).toHaveLength(1);
    expect(byId('app-lock-screen')).toHaveLength(0);

    act(() => {
      tree!.update(
        <AppLockGate initialLockMethod="pattern" deferLockScreen={false}>
          <Text>home</Text>
        </AppLockGate>,
      );
    });
    expect(byId('app-lock-cover')).toHaveLength(0);
    expect(byId('app-lock-screen').length).toBeGreaterThan(0);
  });

  it('shows nothing extra when unlocked', () => {
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <AppLockGate initialLockMethod={null} deferLockScreen>
          <Text>home</Text>
        </AppLockGate>,
      );
    });
    expect(
      tree!.root.findAll((n) => n.props.testID === 'app-lock-cover'),
    ).toHaveLength(0);
  });
});
