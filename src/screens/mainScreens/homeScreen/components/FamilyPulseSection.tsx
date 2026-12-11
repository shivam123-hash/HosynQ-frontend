import React, { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { Colors, Fonts } from '../../../../units';
import { FamilyMemberStatus, SmartSuggestion } from '../types';

export interface FamilyPulseSectionProps {
  members?: FamilyMemberStatus[];
  familyName?: string;
  memberCount?: number;
  /** Real suggestion from the Home API (SUGGESTIONS section); card hidden when null. */
  suggestion?: SmartSuggestion | null;
  todayMetricsText?: string;
  weatherText?: string;
  importantDateText?: string | null;
  safeText?: string;
  onOpenPulse?: () => void;
  onFamilyPress?: () => void;
  onMemberPress?: (member?: FamilyMemberStatus) => void;
  onWeatherPress?: () => void;
}

const FamilyPulseSection: React.FC<FamilyPulseSectionProps> = ({
  members = [],
  familyName,
  memberCount,
  suggestion,
  todayMetricsText,
  weatherText,
  importantDateText,
  safeText,
  onOpenPulse,
  onFamilyPress,
  onMemberPress,
  onWeatherPress,
}) => {

  const displayFamilyName = familyName?.trim() || 'The Sharma Family';
  const familyInitial = displayFamilyName.charAt(0).toUpperCase() || 'S';
  const count = memberCount ?? (members.length > 0 ? members.length : 2);
  const countText = `${count} ${count === 1 ? 'member' : 'members'}`;

  const handlePressFamily = () => {
    if (onFamilyPress) {
      onFamilyPress();
    } else if (onMemberPress) {
      onMemberPress(members[0]);
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.card}>
        {/* Section Header */}
        <View style={styles.headerRow}>
          <Text style={styles.title}>Family Pulse</Text>
          <TouchableOpacity
            onPress={onOpenPulse}
            activeOpacity={0.7}
            style={styles.openBtn}
          >
            <Text style={styles.openText}>Open</Text>
          </TouchableOpacity>
        </View>

        {/* Everyone is Safe Banner */}
        <View style={styles.safeBanner}>
          <Feather name="shield" size={16} color="#6FD9A6" />
          <Text style={styles.safeBannerText}>{safeText || 'Everyone is safe'}</Text>
        </View>

        {/* Family Name Card / Box */}
        <TouchableOpacity
          onPress={handlePressFamily}
          activeOpacity={0.75}
          style={styles.familyBox}
          accessibilityRole="button"
          accessibilityLabel={`${displayFamilyName}, ${countText}`}
        >
          <View style={styles.familyBoxLeft}>
            <View style={styles.familyAvatarCircle}>
              <Text style={styles.familyAvatarText}>{familyInitial}</Text>
            </View>
            <View style={styles.familyInfo}>
              <Text style={styles.familyBoxName} numberOfLines={1}>
                {displayFamilyName}
              </Text>
              <Text style={styles.familyBoxMeta}>{countText} · Tap to view hub</Text>
            </View>
          </View>
          <View style={styles.familyBoxRight}>
            <Feather name="chevron-right" size={18} color="#8A97AB" />
          </View>
        </TouchableOpacity>

        {/* Metrics Row (Today & Weather) */}
        <View style={styles.metricsRow}>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>TODAY</Text>
            <Text style={styles.metricValue} numberOfLines={1}>
              {todayMetricsText || '0 events, 0 tasks'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.metricCard}
            activeOpacity={onWeatherPress ? 0.7 : 1}
            onPress={onWeatherPress}
            disabled={!onWeatherPress}
          >
            <Text style={styles.metricLabel}>WEATHER</Text>
            {/* Two lines, so "18°C, patchy rain nearby" isn't cut off */}
            <Text style={styles.metricValue} numberOfLines={2}>
              {weatherText || 'Weather unavailable'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Birthday / Important Date Alert Banner */}
        {importantDateText ? (
          <View style={styles.birthdayBanner}>
            <Feather name="gift" size={16} color="#F6C08E" />
            <Text style={styles.birthdayText} numberOfLines={1}>
              {importantDateText}
            </Text>
          </View>
        ) : null}

        {/* AI Smart Suggestion (text only, from the Home API; hidden when none) */}
        {suggestion?.text ? (
          <View style={styles.suggestionCard}>
            <View style={[styles.suggestionContentRow, styles.suggestionContentRowLast]}>
              <Text style={styles.sparkleIcon}>✦</Text>
              <Text style={styles.suggestionText}>{suggestion.text}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
};

export default memo(FamilyPulseSection);

const styles = StyleSheet.create({
  suggestionContentRowLast: {
    marginBottom: 0,
  },
  section: {
    marginHorizontal: 16,
    marginBottom: 30,
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#1F3352',
    padding: 16,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 34,
  },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
  },
  openBtn: {
    height: 32,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: 'rgba(240, 144, 52, 0.16)',
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  openText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Fonts.medium,
    color: Colors.primary,
  },
  safeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#2F6B52',
    borderRadius: 22,
    height: 42,
    paddingHorizontal: 14,
    gap: 10,
  },
  safeBannerText: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: Fonts.medium,
    color: '#6FD9A6',
  },
  familyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F1D33',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.borderBold || '#1F3352',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  familyBoxLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  familyAvatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(240, 145, 58, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(240, 145, 58, 0.3)',
  },
  familyAvatarText: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: Colors.primary,
  },
  familyInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  familyBoxName: {
    fontSize: 14.5,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
    marginBottom: 2,
  },
  familyBoxMeta: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: '#8A97AB',
  },
  familyBoxRight: {
    marginLeft: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.borderBold || '#1F3352',
    backgroundColor: 'transparent',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 3,
    height: 62,
    justifyContent: 'center',
  },
  metricLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: Fonts.bold,
    color: '#8A97AB',
    letterSpacing: 1.0,
  },
  metricValue: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: Fonts.semiBold,
    color: '#FFFFFF',
  },
  birthdayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#5A4128',
    backgroundColor: 'transparent',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
    height: 44,
  },
  birthdayText: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Fonts.medium,
    color: '#F6C08E',
    flex: 1,
  },
  suggestionCard: {
    backgroundColor: '#0B1A2F',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.borderBold || '#1F3352',
    padding: 16,
    gap: 14,
  },
  suggestionContentRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sparkleIcon: {
    color: Colors.primary,
    fontSize: 16,
    lineHeight: 20,
    marginTop: 1,
  },
  suggestionText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 20,
    fontFamily: Fonts.regular,
    letterSpacing: 0.15,
    color: '#E6EBF2',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 38,
  },
  confirmBtn: {
    height: 38,
    backgroundColor: Colors.primary,
    borderRadius: 20,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmBtnText: {
    fontSize: 12.5,
    fontFamily: Fonts.bold,
    color: Colors.background || '#0B1A2F',
  },
  editBtn: {
    height: 38,
    borderWidth: 1.5,
    borderColor: '#3A4556',
    backgroundColor: 'transparent',
    borderRadius: 20,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editBtnText: {
    fontSize: 12.5,
    fontFamily: Fonts.medium,
    color: '#C9D1DC',
  },
  ignoreBtn: {
    height: 38,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ignoreBtnText: {
    fontSize: 12.5,
    fontFamily: Fonts.medium,
    color: '#8A97AB',
  },
  feedbackStateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  feedbackLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  feedbackSuccessText: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: '#4CC38A',
  },
  feedbackIgnoredText: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: '#8A97AB',
  },
  undoText: {
    fontSize: 13,
    fontFamily: Fonts.bold,
    color: Colors.primary,
  },
});
