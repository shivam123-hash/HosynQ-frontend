import React, { ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../../../units/Colors';

export type SectionBadgeType = 'done' | 'due' | 'soon' | 'pending' | 'locked' | 'none';

export interface LifeProfileSectionItemProps {
  id: string;
  title: string;
  subtitle: string;
  icon: ReactNode;
  iconBgColor?: string;
  iconBorderColor?: string;
  badgeText?: string | null;
  badgeType?: SectionBadgeType;
  isLocked?: boolean;
  onPress?: () => void;
  showDivider?: boolean;
}

const LifeProfileSectionItem: React.FC<LifeProfileSectionItemProps> = ({
  title,
  subtitle,
  icon,
  iconBgColor = 'rgba(56, 189, 248, 0.1)',
  iconBorderColor = 'rgba(56, 189, 248, 0.3)',
  badgeText,
  badgeType = 'none',
  isLocked = false,
  onPress,
  showDivider = true,
}) => {
  const isDone = badgeType === 'done' || badgeText?.toLowerCase() === 'done';
  const isLockedBadge = isLocked || badgeType === 'locked' || badgeText?.toLowerCase() === 'locked';
  const isPending =
    !isLockedBadge && (badgeType === 'pending' || badgeText?.toLowerCase().includes('pending'));
  const isWarning =
    !isLockedBadge &&
    (badgeType === 'due' ||
      badgeType === 'soon' ||
      badgeText?.toLowerCase().includes('due') ||
      badgeText?.toLowerCase().includes('soon'));

  const effectiveBadgeText = isLocked ? 'Locked' : badgeText;

  return (
    <View>
      <TouchableOpacity
        activeOpacity={isLocked ? 0.6 : 0.7}
        onPress={onPress}
        style={[styles.rowContainer, isLocked && styles.rowLocked]}
      >
        {/* Left Icon Square */}
        <View
          style={[
            styles.iconBox,
            {
              backgroundColor: isLocked ? 'rgba(148, 163, 184, 0.08)' : iconBgColor,
              borderColor: isLocked ? 'rgba(148, 163, 184, 0.2)' : iconBorderColor,
            },
          ]}
        >
          {icon}
        </View>

        {/* Center Text Details */}
        <View style={styles.textContainer}>
          <Text style={[styles.titleText, isLocked && styles.titleLocked]}>{title}</Text>
          <Text style={[styles.subtitleText, isLocked && styles.subtitleLocked]}>
            {isLocked ? 'Permission required to unlock' : subtitle}
          </Text>
        </View>

        {/* Right Badge (if any) */}
        {effectiveBadgeText ? (
          <View
            style={[
              styles.badgePill,
              isDone && styles.badgePillDone,
              isWarning && styles.badgePillWarning,
              isPending && styles.badgePillPending,
              isLockedBadge && styles.badgePillLocked,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                isDone && styles.badgeTextDone,
                isWarning && styles.badgeTextWarning,
                isPending && styles.badgeTextPending,
                isLockedBadge && styles.badgeTextLocked,
              ]}
            >
              {effectiveBadgeText}
            </Text>
          </View>
        ) : null}

        {/* Right Icon: Lock if locked, else Chevron */}
        {isLocked ? (
          <Feather
            name="lock"
            size={16}
            color="#8E9CAE"
            style={styles.chevronIcon}
          />
        ) : (
          <Feather
            name="chevron-right"
            size={16}
            color="rgba(255, 255, 255, 0.3)"
            style={styles.chevronIcon}
          />
        )}
      </TouchableOpacity>

      {showDivider && <View style={styles.divider} />}
    </View>
  );
};

export default LifeProfileSectionItem;

const styles = StyleSheet.create({
  rowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rowLocked: {
    opacity: 0.6,
  },
  titleLocked: {
    color: '#94A3B8',
  },
  subtitleLocked: {
    color: '#64748B',
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
    justifyContent: 'center',
    marginRight: 8,
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-SemiBold',
    lineHeight: RFValue(16.5),
  },
  subtitleText: {
    color: Colors.textSecondary,
    fontSize: RFValue(10.5),
    lineHeight: RFValue(14.5),
    marginTop: 2.5,
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 6,
  },
  badgePillDone: {
    backgroundColor: 'rgba(45, 212, 191, 0.12)',
    borderColor: 'rgba(45, 212, 191, 0.6)',
  },
  badgePillWarning: {
    backgroundColor: 'rgba(240, 145, 58, 0.12)',
    borderColor: 'rgba(240, 145, 58, 0.6)',
  },
  badgePillPending: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: 'rgba(148, 163, 184, 0.4)',
  },
  badgePillLocked: {
    backgroundColor: 'rgba(148, 163, 184, 0.1)',
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  badgeText: {
    fontSize: RFValue(10),
    fontFamily: 'Roboto-SemiBold',
  },
  badgeTextDone: {
    color: '#2DD4BF',
  },
  badgeTextWarning: {
    color: '#F0913A',
  },
  badgeTextPending: {
    color: '#94A3B8',
  },
  badgeTextLocked: {
    color: '#94A3B8',
  },
  chevronIcon: {
    marginLeft: 1,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    marginHorizontal: 14,
  },
});

