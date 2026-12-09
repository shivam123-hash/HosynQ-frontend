import React, { useEffect, useState } from 'react';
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

export const appAlert = (
  title: string,
  message?: string,
  buttons?: AppAlertButton[],
  options?: AppAlertOptions,
): void => {
  const list = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
  if (!listener) {
    // No host mounted (e.g. a screen rendered on its own in a test): fall back to the system alert.
    Alert.alert(title, message, list);
    return;
  }
  queue = [
    ...queue,
    { id: nextId++, title, message, buttons: list, type: options?.type ?? inferType(title, list) },
  ];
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
