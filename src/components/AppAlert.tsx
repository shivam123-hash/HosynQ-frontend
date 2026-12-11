import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AppDialog, { AppDialogType } from './AppDialog';

/**
 * The app's own alert: the AppDialog modal, called like Alert.alert.
 *
 *   appAlert('Couldn’t save', 'Please try again.');
 *   appAlert('Delete vaccine?', 'This can’t be undone.', [
 *     { text: 'Cancel', style: 'cancel' },
 *     { text: 'Delete', style: 'destructive', onPress: remove },
 *   ]);
 *
 * Mount <AppAlertHost /> once near the root (App.tsx). Alerts raised while one is
 * showing wait their turn.
 *
 * Inside a react-native <Modal>, use useLocalAppAlert() instead: the root host is
 * presented from the app's root view controller, which iOS will not present over
 * an open Modal, so a global alert raised there would never show.
 */

export interface AppAlertButton {
  text: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

export interface AppAlertOptions {
  /** Icon and colour of the dialog. Worked out from the title and buttons when left out. */
  type?: AppDialogType;
}

interface AlertRequest {
  id: number;
  title: string;
  message?: string;
  buttons: AppAlertButton[];
  type: AppDialogType;
}

type Listener = (queue: AlertRequest[]) => void;

let queue: AlertRequest[] = [];
let nextId = 1;
let listener: Listener | null = null;

const inferType = (title: string, buttons: AppAlertButton[]): AppDialogType => {
  if (buttons.some((b) => b.style === 'destructive')) return 'danger';
  if (/success|saved|done/i.test(title)) return 'success';
  if (/error|fail|couldn|could not|can.?t|unable|invalid|required|missing/i.test(title)) {
    return 'warning';
  }
  return 'info';
};

export type AppAlertFn = (
  title: string,
  message?: string,
  buttons?: AppAlertButton[],
  options?: AppAlertOptions,
) => void;

const buildRequest = (
  title: string,
  message: string | undefined,
  buttons: AppAlertButton[] | undefined,
  options: AppAlertOptions | undefined,
): AlertRequest => {
  const list = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
  return {
    id: nextId++,
    title,
    message,
    buttons: list,
    type: options?.type ?? inferType(title, list),
  };
};

export const appAlert: AppAlertFn = (title, message, buttons, options) => {
  const request = buildRequest(title, message, buttons, options);
  if (!listener) {
    // No host mounted (e.g. a screen rendered on its own in a test): fall back to the system alert.
    Alert.alert(title, message, request.buttons);
    return;
  }
  queue = [...queue, request];
  listener(queue);
};

export const AppAlertHost: React.FC = () => {
  const [items, setItems] = useState<AlertRequest[]>(queue);

  useEffect(() => {
    listener = setItems;
    setItems(queue);
    return () => {
      if (listener === setItems) listener = null;
    };
  }, []);

  const current = items[0];
  if (!current) return null;

  const dismiss = (button?: AppAlertButton) => {
    queue = queue.filter((q) => q.id !== current.id);
    setItems(queue);
    // Run the action after the dialog is gone, so it can open the next one.
    button?.onPress?.();
  };

  return <AlertDialogView request={current} onDismiss={dismiss} inline={false} />;
};

/**
 * An alert queue owned by one screen or Modal. Render `alertHost` as the LAST
 * child of that screen's / Modal's root view: the dialog is drawn there as an
 * overlay, so it shows above the Modal without opening another native modal.
 *
 *   const { alert, alertHost } = useLocalAppAlert();
 *   alert('Couldn’t save', 'Please try again.');
 *   return <View style={{ flex: 1 }}>...{alertHost}</View>;
 */
export const useLocalAppAlert = (): { alert: AppAlertFn; alertHost: React.ReactNode } => {
  const [items, setItems] = useState<AlertRequest[]>([]);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const alert = useCallback<AppAlertFn>((title, message, buttons, options) => {
    // Raised after an await on a screen that has closed: nothing left to draw on.
    if (!mounted.current) return;
    const request = buildRequest(title, message, buttons, options);
    setItems((prev) => [...prev, request]);
  }, []);

  const current = items[0];
  const alertHost = useMemo(() => {
    if (!current) return null;
    const dismiss = (button?: AppAlertButton) => {
      setItems((prev) => prev.filter((q) => q.id !== current.id));
      button?.onPress?.();
    };
    return <AlertDialogView key={current.id} request={current} onDismiss={dismiss} inline />;
  }, [current]);

  return { alert, alertHost };
};

const AlertDialogView: React.FC<{
  request: AlertRequest;
  onDismiss: (button?: AppAlertButton) => void;
  /** true: drawn in place (inside a Modal); false: its own native Modal. */
  inline: boolean;
}> = ({ request: current, onDismiss: dismiss, inline }) => {

  const cancelButton = current.buttons.find((b) => b.style === 'cancel');
  const actionButtons = current.buttons.filter((b) => b !== cancelButton);

  // One or two buttons: the dialog's own primary + secondary buttons.
  // More than that (a choice between options): a list of options, Cancel underneath.
  const asList = actionButtons.length > 1;
  const primary = asList ? undefined : actionButtons[0];
  const dismissable =
    Boolean(cancelButton) || !primary || (actionButtons.length === 1 && !primary.onPress);
  const secondary = asList
    ? cancelButton ?? { text: 'Cancel', style: 'cancel' as const }
    : cancelButton;

  return (
    <AppDialog
      visible
      type={current.type}
      title={current.title}
      description={current.message}
      primaryButtonText={primary?.text}
      primaryButtonVariant={primary?.style === 'destructive' ? 'danger' : 'primary'}
      onPrimaryPress={() => dismiss(primary)}
      secondaryButtonText={secondary?.text}
      onSecondaryPress={() => dismiss(secondary)}
      // Back button / tapping outside acts like Cancel. A plain notice (one button, no action)
      // can be dismissed too; an alert that needs a real choice can't.
      onClose={() => (dismissable ? dismiss(cancelButton) : undefined)}
      closeOnBackdropPress={dismissable}
      asModal={!inline}
    >
      {asList ? (
        <View style={styles.optionList}>
          {actionButtons.map((button) => (
            <TouchableOpacity
              key={button.text}
              style={styles.option}
              onPress={() => dismiss(button)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={button.text}
            >
              <Text
                style={[styles.optionText, button.style === 'destructive' && styles.optionTextDanger]}
              >
                {button.text}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </AppDialog>
  );
};

export default appAlert;

const styles = StyleSheet.create({
  optionList: {
    alignSelf: 'stretch',
    marginTop: 4,
    marginBottom: 4,
  },
  option: {
    borderWidth: 1,
    borderColor: '#273C56',
    backgroundColor: '#132B45',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    marginBottom: 8,
    alignItems: 'center',
  },
  optionText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
  },
  optionTextDanger: {
    color: '#F87171',
  },
});
