import { NativeModules } from 'react-native';

// Matches the video's background and the native launch screens, so there is no
// colour flash between the launch screen, the video and the app.
export const SPLASH_BACKGROUND = '#0B1A2F';

// The video is ~2.6s; if playback stalls, don't block the app.
const SAFETY_TIMEOUT_MS = 8000;
// Native module missing (e.g. Jest, or a binary built before it was added).
const NO_MODULE_FALLBACK_MS = 300;

type SplashModule = {
  play?: () => Promise<boolean>;
  hide?: () => void;
  stop?: () => void;
};

const getModule = (): SplashModule | undefined =>
  NativeModules.HosynQSplashVideo;

let playPromise: Promise<void> | null = null;
let hidden = false;

/**
 * Starts the native video splash (HosynQSplashVideo: AVPlayer on iOS,
 * VideoView on Android), drawn above the app's window. Resolves when the video
 * has finished (or failed, or stalled past the safety timeout).
 *
 * The native layer then HOLDS the last frame, so the app can render underneath
 * without a blank screen; call hideSplashVideo() once the first screen is ready.
 * Calling it again returns the same promise.
 */
export const playSplashVideo = (): Promise<void> => {
  if (playPromise) return playPromise;
  playPromise = new Promise<void>((resolve) => {
    const splashModule = getModule();
    if (!splashModule || typeof splashModule.play !== 'function') {
      setTimeout(resolve, NO_MODULE_FALLBACK_MS);
      return;
    }
    const safetyTimer = setTimeout(resolve, SAFETY_TIMEOUT_MS);
    Promise.resolve(splashModule.play())
      .catch(() => undefined)
      .then(() => {
        clearTimeout(safetyTimer);
        resolve();
      });
  });
  return playPromise;
};

/** Fades the native splash layer out (safe to call more than once). */
export const hideSplashVideo = (): void => {
  if (hidden) return;
  hidden = true;
  const splashModule = getModule();
  if (!splashModule) return;
  if (typeof splashModule.hide === 'function') splashModule.hide();
  else if (typeof splashModule.stop === 'function') splashModule.stop();
};

/** Test helper: forget the state of the previous run. */
export const __resetSplashVideoForTests = () => {
  playPromise = null;
  hidden = false;
};
