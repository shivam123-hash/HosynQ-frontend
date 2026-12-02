import React, { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Colors from '../../../../units/Colors';

export interface LifeProfileBannerProps {
  progressPercent?: number;
  completedSections?: number;
  totalSections?: number;
  onContinue?: () => void;
}

const LifeProfileBanner: React.FC<LifeProfileBannerProps> = ({
  progressPercent = 0,
  completedSections = 0,
  totalSections = 5,
  onContinue,
}) => {
  const clampedPercent = Math.min(Math.max(Math.round(progressPercent), 0), 100);
  const ctaLabel = clampedPercent === 0 ? 'Start' : 'Continue';

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onContinue}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Life Profile ${clampedPercent}% complete, ${ctaLabel}`}
    >
      {/* Top Header */}
      <View style={styles.topRow}>
        <Text style={styles.tagText}>LIFE PROFILE</Text>
        <Text style={styles.percentText}>{clampedPercent}%</Text>
      </View>

      {/* Main Copy */}
      <Text style={styles.title}>Complete your profile</Text>
      <Text style={styles.subtitle}>
        Unlock personalised reminders and family insights.
      </Text>

      {/* Progress Bar */}
      <View style={styles.progressBarTrack}>
        <View style={[styles.progressBarFill, { width: `${clampedPercent}%` }]} />
      </View>

      {/* Footer Meta & Start/Continue Link */}
      <View style={styles.footerRow}>
        <Text style={styles.metaText}>
          {completedSections} of {totalSections} sections done
        </Text>
        <View style={styles.continueTouch}>
          <Text style={styles.continueText}>{ctaLabel}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(LifeProfileBanner);

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#13233A',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    borderStyle: 'dashed',
    marginHorizontal: 16,
    marginBottom: 24,
    padding: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  tagText: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
    letterSpacing: 0.6,
  },
  percentText: {
    fontSize: 12,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
  },
  title: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.text,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 16,
    marginBottom: 12,
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: '#1F3249',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 3,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  continueTouch: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  continueText: {
    fontSize: 12,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
  },
});
