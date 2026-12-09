import { ActionSheetIOS, Linking, NativeModules, Platform } from 'react-native';

export type OpenEmailAppResult = 'opened' | 'cancelled' | 'no-app';

/** iOS email apps we can detect (each scheme must be listed in Info.plist LSApplicationQueriesSchemes). */
const IOS_EMAIL_APPS: { name: string; url: string }[] = [
  { name: 'Mail', url: 'message://' },
  { name: 'Gmail', url: 'googlegmail://' },
  { name: 'Outlook', url: 'ms-outlook://' },
  { name: 'Yahoo Mail', url: 'ymail://' },
  { name: 'Spark', url: 'readdle-spark://' },
  { name: 'Proton Mail', url: 'protonmail://' },
];

const openOnIOS = async (title: string): Promise<OpenEmailAppResult> => {
  const checks = await Promise.all(
    IOS_EMAIL_APPS.map(app =>
      Linking.canOpenURL(app.url).then(
        ok => ok,
        () => false,
      ),
    ),
  );
  const installed = IOS_EMAIL_APPS.filter((_, i) => checks[i]);

  if (installed.length === 0) return 'no-app';
  if (installed.length === 1) {
    await Linking.openURL(installed[0].url);
    return 'opened';
  }

  return new Promise(resolve => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...installed.map(app => app.name), 'Cancel'],
        cancelButtonIndex: installed.length,
      },
      index => {
        if (index >= installed.length) {
          resolve('cancelled');
          return;
        }
        Linking.openURL(installed[index].url).then(
          () => resolve('opened'),
          () => resolve('no-app'),
        );
      },
    );
  });
};

/**
 * Opens the user's email inbox so they can tap the sign-in link.
 * One email app → opens it directly; several → lets the user pick
 * (Android system chooser / iOS action sheet).
 */
export const openEmailApp = async (
  title = 'Open email app',
): Promise<OpenEmailAppResult> => {
  if (Platform.OS === 'ios') {
    return openOnIOS(title);
  }

  const native = NativeModules.HosynQEmailApp;
  if (native && typeof native.openInbox === 'function') {
    const opened: boolean = await native.openInbox(title);
    return opened ? 'opened' : 'no-app';
  }

  // Native module missing (app not rebuilt yet): at least try the mail handler.
  try {
    await Linking.openURL('mailto:');
    return 'opened';
  } catch {
    return 'no-app';
  }
};
