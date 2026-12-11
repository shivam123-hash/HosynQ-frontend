import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AppDialog from '../../../../components/AppDialog';
import Colors from '../../../../units/Colors';

import { Fonts, Typography } from '../../../../units';

export type RepeatEditScope = 'this_only' | 'all_future';

/** The backend's `scope` value for a choice in this dialog. */
export const toApiRepeatScope = (
  scope: RepeatEditScope
): 'THIS_ONE' | 'THIS_AND_FUTURE' =>
  scope === 'this_only' ? 'THIS_ONE' : 'THIS_AND_FUTURE';

export interface EditRepeatingConfirmModalProps {
  visible: boolean;
  repeatInterval?: string; // e.g. "every month"
  dueDateText?: string; // e.g. "31 Oct"
  onClose: () => void;
  onConfirm: (scope: RepeatEditScope) => void;
  /** false: the repeat rule itself changed, which only "this and all future" can do. */
  allowThisOne?: boolean;
  /** false renders the dialog in place instead of as a native Modal. */
  asModal?: boolean;
  confirmText?: string;
}

const EditRepeatingConfirmModal: React.FC<EditRepeatingConfirmModalProps> = ({
  visible,
  repeatInterval = 'every month',
  dueDateText = '31 Oct',
  onClose,
  onConfirm,
  allowThisOne = true,
  asModal = true,
  confirmText = 'Save changes',
}) => {
  const [selectedScope, setSelectedScope] = useState<RepeatEditScope>('all_future');

  // Every opening starts from the safe default.
  useEffect(() => {
    if (visible) setSelectedScope('all_future');
  }, [visible]);

  const handleSave = () => {
    onConfirm(selectedScope);
    onClose();
  };

  return (
    <AppDialog
      visible={visible}
      type="custom"
      iconName="repeat"
      iconColor={Colors.primary}
      iconCircleBorderColor={Colors.borderBold}
      iconCircleBgColor={Colors.background}
      title="Change just this one?"
      description={
        allowThisOne
          ? `This task repeats ${repeatInterval}.`
          : `It will now repeat ${repeatInterval}. A change to how often it repeats applies to this one and all future ones.`
      }
      primaryButtonText={confirmText}
      primaryButtonVariant="primary"
      onPrimaryPress={handleSave}
      secondaryButtonText="Cancel"
      secondaryButtonColor={Colors.primary}
      onSecondaryPress={onClose}
      onClose={onClose}
      asModal={asModal}
    >
      <View style={styles.optionsCard}>
        {/* Option 1: Only this one */}
        <TouchableOpacity
          style={[
            styles.optionRow,
            selectedScope === 'this_only' && styles.optionRowSelected,
            !allowThisOne && styles.optionRowDisabled,
          ]}
          onPress={() => setSelectedScope('this_only')}
          disabled={!allowThisOne}
          activeOpacity={0.7}
          accessibilityRole="radio"
          accessibilityLabel="Only this one"
          accessibilityState={{
            selected: selectedScope === 'this_only',
            disabled: !allowThisOne,
          }}
        >
          <View style={styles.optionTextCol}>
            <Text style={styles.optionTitle}>Only this one</Text>
            <Text style={styles.optionSubtitle}>
              {allowThisOne
                ? `Due ${dueDateText}`
                : 'Not available when the repeat changes'}
            </Text>
          </View>

          <View
            style={[
              styles.radioCircle,
              selectedScope === 'this_only' && styles.radioCircleSelected,
            ]}
          >
            {selectedScope === 'this_only' && (
              <View style={styles.radioInnerDot} />
            )}
          </View>
        </TouchableOpacity>

        <View style={styles.divider} />

        {/* Option 2: This and all future ones */}
        <TouchableOpacity
          style={[
            styles.optionRow,
            selectedScope === 'all_future' && styles.optionRowSelected,
          ]}
          onPress={() => setSelectedScope('all_future')}
          activeOpacity={0.7}
          accessibilityRole="radio"
          accessibilityLabel="This and all future ones"
          accessibilityState={{ selected: selectedScope === 'all_future' }}
        >
          <View style={styles.optionTextCol}>
            <Text style={styles.optionTitle}>This and all future ones</Text>
            <Text style={styles.optionSubtitle}>
              {`From ${dueDateText} onwards`}
            </Text>
          </View>

          <View
            style={[
              styles.radioCircle,
              selectedScope === 'all_future' && styles.radioCircleSelected,
            ]}
          >
            {selectedScope === 'all_future' && (
              <View style={styles.radioInnerDot} />
            )}
          </View>
        </TouchableOpacity>
      </View>
    </AppDialog>
  );
};

export default EditRepeatingConfirmModal;

const styles = StyleSheet.create({
  optionsCard: {
    width: '100%',
    backgroundColor: Colors.transparent,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    overflow: 'hidden',
    marginBottom: 20,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: Colors.transparent,
  },
  optionRowDisabled: {
    opacity: 0.45,
  },
  optionRowSelected: {
    backgroundColor: Colors.cardSelected,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderBold,
  },
  optionTextCol: {
    flex: 1,
    marginRight: 12,
  },
  optionTitle: {
    fontSize: Typography.size.bodyMedium,
    fontFamily: Fonts.semiBold,
    color: Colors.textLightMutedAlt,
  },
  optionSubtitle: {
    fontSize: Typography.size.bodySmall,
    color: Colors.textSecondaryMuted,
    marginTop: 2,
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.handleMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioCircleSelected: {
    borderColor: Colors.primary,
  },
  radioInnerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },
});
