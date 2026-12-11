import React, { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import Ionicons from '@react-native-vector-icons/ionicons';
import { Colors, Fonts } from '../../../../units';

export interface QuickActionsBarProps {
  onAddTask?: () => void;
  onAddEvent?: () => void;
  onHeadingHome?: () => void;
  onScan?: () => void;
  isScanLocked?: boolean;
}

const QuickActionsBar: React.FC<QuickActionsBarProps> = ({
  onAddTask,
  onAddEvent,
  onHeadingHome,
  onScan,
  isScanLocked = false,
}) => {
  const actions = [
    {
      id: 'add-task',
      label: 'Add task',
      locked: false,
      renderIcon: () => (
        <Feather name="check-square" size={24} color="#F0913A" />
      ),
      onPress: onAddTask,
    },
    {
      id: 'add-event',
      label: 'Add event',
      locked: false,
      renderIcon: () => (
        <Feather name="calendar" size={24} color="#F0913A" />
      ),
      onPress: onAddEvent,
    },
    {
      id: 'heading-home',
      label: 'Heading home',
      locked: false,
      renderIcon: () => (
        <Feather name="navigation" size={24} color="#F0913A" />
      ),
      onPress: onHeadingHome,
    },
    {
      id: 'scan',
      label: 'Scan',
      locked: isScanLocked,
      renderIcon: () => (
        <Ionicons
          name="scan-outline"
          size={24}
          color={isScanLocked ? '#8E9CAE' : '#F0913A'}
        />
      ),
      onPress: onScan,
    },
  ];

  return (
    <View style={styles.container}>
      {actions.map((action) => (
        <TouchableOpacity
          key={action.id}
          onPress={action.onPress}
          activeOpacity={0.7}
          style={[styles.actionItem, action.locked && styles.actionItemLocked]}
          accessibilityRole="button"
          accessibilityLabel={action.label}
        >
          <View style={[styles.ring, action.locked && styles.ringLocked]}>
            {action.renderIcon()}
            {action.locked && (
              <View style={styles.lockBadge}>
                <Feather name="lock" size={10} color="#8E9CAE" />
              </View>
            )}
          </View>
          {/* Android wrapped "Add task" onto two lines and then clipped the second one, so only
              "Add" showed. One line across the full column width, shrinking a little if the
              phone's font size is large, keeps every label whole. */}
          <Text
            style={[styles.label, action.locked && styles.labelLocked]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            textBreakStrategy="simple"
            maxFontSizeMultiplier={1.2}
          >
            {action.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

export default memo(QuickActionsBar);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 30,
    gap: 8,
  },
  actionItem: {
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  ring: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: '#3A4556',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionItemLocked: {
    opacity: 0.6,
  },
  ringLocked: {
    borderColor: 'rgba(142, 156, 174, 0.35)',
    backgroundColor: 'rgba(142, 156, 174, 0.08)',
  },
  lockBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#121C2F',
    borderWidth: 1,
    borderColor: 'rgba(142, 156, 174, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  labelLocked: {
    color: '#8E9CAE',
  },
  label: {
    alignSelf: 'stretch',
    fontSize: 11.5,
    lineHeight: 15,
    includeFontPadding: false,
    fontFamily: Fonts.medium,
    color: '#CAD4DF',
    textAlign: 'center',
  },
});
