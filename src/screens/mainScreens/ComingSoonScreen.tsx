import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';

export interface ComingSoonScreenProps {
  /** Header bar title (defaults to "Coming soon") */
  title?: string;
  /** Feature name shown in the hero heading */
  featureName?: string;
  /** Optional description explaining what is coming */
  description?: string;
  /** Optional Feather icon name (defaults to "clock") */
  icon?: string;
  /** Back button / primary CTA handler */
  onBack?: () => void;
  /** Primary button label (defaults to "Go back") */
  buttonLabel?: string;
}

export const ComingSoonScreen: React.FC<ComingSoonScreenProps> = ({
  title,
  featureName = 'Coming soon',
  description = 'We are crafting this feature for your family space. It will be available in an upcoming update.',
  icon = 'clock',
  onBack,
  buttonLabel = 'Go back',
}) => {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(insets.top, 20) + 8,
          paddingBottom: Math.max(insets.bottom, 16) + 16,
        },
      ]}
    >
      <StatusBar barStyle="light-content" />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={onBack}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Feather name="chevron-left" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.topBarTitle} numberOfLines={1}>
          {title || featureName}
        </Text>

        <View style={styles.topBarRightPlaceholder} />
      </View>

      {/* Center Hero */}
      <View style={styles.centerContent}>
        <View style={styles.outerRing}>
          <View style={styles.innerRing}>
            <Feather name={icon as any} size={30} color="#F0913A" />
          </View>
        </View>

        <View style={styles.badge}>
          <Text style={styles.badgeText}>COMING SOON</Text>
        </View>

        <Text style={styles.heroTitle}>{featureName}</Text>
        <Text style={styles.heroSubtitle}>{description}</Text>

        <View style={styles.infoCard}>
          <View style={styles.infoIconBox}>
            <Feather name="bell" size={16} color="#F0913A" />
          </View>
          <Text style={styles.infoText}>
            This section will unlock automatically once it’s ready for your family.
          </Text>
        </View>
      </View>

      {/* Bottom CTA */}
      {onBack && (
        <View style={styles.bottomArea}>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={onBack}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={buttonLabel}
          >
            <Text style={styles.primaryBtnText}>{buttonLabel}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

export default ComingSoonScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1A2F',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#233348',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  topBarTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    marginHorizontal: 12,
  },
  topBarRightPlaceholder: {
    width: 44,
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  outerRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1.5,
    borderColor: 'rgba(240, 145, 58, 0.35)',
    backgroundColor: 'rgba(240, 145, 58, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  innerRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    borderColor: '#F0913A',
    backgroundColor: 'rgba(240, 145, 58, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(240, 145, 58, 0.45)',
    backgroundColor: 'rgba(240, 145, 58, 0.12)',
    marginBottom: 14,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: '#F0913A',
    letterSpacing: 1.2,
  },
  heroTitle: {
    fontSize: 24,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 10,
  },
  heroSubtitle: {
    fontSize: 14,
    fontFamily: 'Roboto-Regular',
    color: '#8A97AB',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 24,
  },
  infoCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#122440',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 14,
  },
  infoIconBox: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(240, 145, 58, 0.45)',
    backgroundColor: 'rgba(240, 145, 58, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Roboto-Regular',
    color: '#CAD4DF',
    lineHeight: 18,
  },
  bottomArea: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F0913A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
});
