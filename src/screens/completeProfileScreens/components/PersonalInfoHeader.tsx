import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';

export interface PersonalInfoHeaderProps {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  icon?: 'back' | 'close';
  /** Optional button on the right, e.g. Edit. Without it the title stays centred on a spacer. */
  rightAction?: {
    icon: 'edit-2';
    accessibilityLabel: string;
    onPress: () => void;
  };
}

const PersonalInfoHeader: React.FC<PersonalInfoHeaderProps> = ({
  title = 'Personal information',
  subtitle = 'Priya · Section 1 of 5',
  onBack,
  icon = 'back',
  rightAction,
}) => {
  return (
    <View style={styles.headerContainer}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={onBack}
        style={styles.backButton}
        accessibilityRole="button"
        accessibilityLabel={icon === 'close' ? 'Close' : 'Go back'}
      >
        <Feather
          name={icon === 'close' ? 'x' : 'chevron-left'}
          size={icon === 'close' ? 18 : 22}
          color="#FFFFFF"
        />
      </TouchableOpacity>

      <View style={styles.titleContainer}>
        <Text style={styles.titleText} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitleText} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {rightAction ? (
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={rightAction.onPress}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={rightAction.accessibilityLabel}
        >
          <Feather name={rightAction.icon} size={17} color="#FFFFFF" />
        </TouchableOpacity>
      ) : (
        // Spacer to keep title centered
        <View style={styles.spacer} />
      )}
    </View>
  );
};

export default PersonalInfoHeader;

const styles = StyleSheet.create({
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  titleContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: RFValue(17),
    fontFamily: 'Roboto-Bold',
    textAlign: 'center',
  },
  subtitleText: {
    color: '#8E9BAE',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-Light',
    marginTop: 2,
    textAlign: 'center',
  },
  spacer: {
    width: 40,
    height: 40,
  },
});

