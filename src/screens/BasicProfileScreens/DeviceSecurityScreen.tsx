import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import Ionicons from '@react-native-vector-icons/ionicons';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../../units/Colors';
import CommonBtn from '../../components/CommonBtn';
import PatternSetupModal from '../../components/PatternSetupModal';
import { SecurityOptionCard } from './components';
import { AppLockMethod } from '../../units/AppLockService';
import useLockMethodSetup from '../../hooks/useLockMethodSetup';

export type SecurityOptionType = AppLockMethod;

export interface DeviceSecurityScreenProps {
  initialOption?: SecurityOptionType;
  onBack?: () => void;
  onContinue?: (selectedOption: SecurityOptionType) => void;
}

/** Android phones mostly unlock with a fingerprint, iPhones with Face ID. */
const RECOMMENDED_METHOD: SecurityOptionType =
  Platform.OS === 'ios' ? 'facelock' : 'fingerprint';

const DeviceSecurityScreen: React.FC<DeviceSecurityScreenProps> = ({
  initialOption,
  onBack,
  onContinue,
}) => {
  const insets = useSafeAreaInsets();
  const [selectedSecurity, setSelectedSecurity] = useState<SecurityOptionType>(
    initialOption ?? RECOMMENDED_METHOD,
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [patternSetupVisible, setPatternSetupVisible] = useState(false);

  const lockSetup = useLockMethodSetup({
    onConfigured: (method) => onContinue?.(method),
  });
  const loading = lockSetup.busy;
  const errorMessage = localError ?? lockSetup.error;

  const selectOption = (id: string) => {
    setSelectedSecurity(id as SecurityOptionType);
    setLocalError(null);
    lockSetup.clearError();
  };

  const handleContinue = async () => {
    setLocalError(null);
    lockSetup.clearError();

    if (selectedSecurity === 'pattern') {
      setPatternSetupVisible(true);
      return;
    }
    if (selectedSecurity === 'device') {
      await lockSetup.choosePhoneLock();
      return;
    }
    // Fingerprint / face: checks it is set up on the phone, helps set it up if not.
    try {
      await lockSetup.setUpBiometric(selectedSecurity);
    } catch (error: any) {
      console.log('[DeviceSecurityScreen] Biometric setup error:', error);
      setLocalError(
        "Couldn't set up this lock on your phone. Try again or choose Pattern.",
      );
    }
  };

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <StatusBar barStyle="light-content" />

      {/* Header Row */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          activeOpacity={0.7}
          style={styles.backButton}
        >
          <Feather name="chevron-left" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.stepText}>Step 1 of 3</Text>
      </View>

      {/* 50% Progress Bar */}
      <View style={styles.progressContainer}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, styles.progressFill50]} />
        </View>
        <Text style={styles.progressText}>50%</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Title and Subtitle */}
        <View style={styles.headingSection}>
          <Text style={styles.title}>Lock HosynQ on this phone</Text>
          <Text style={styles.subtitle}>
            Your family's documents and locations live here.{'\n'}
            Choose how you unlock the app each time you open it.
          </Text>
        </View>

        {/* Three options: Fingerprint, Face, Pattern */}
        <View style={styles.optionsSection}>
          <SecurityOptionCard
            id="fingerprint"
            title={Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint'}
            description="Fastest. Uses the fingerprint already saved on your phone."
            isRecommended={RECOMMENDED_METHOD === 'fingerprint'}
            isSelected={selectedSecurity === 'fingerprint'}
            onSelect={selectOption}
            icon={
              <Ionicons
                name="finger-print-outline"
                size={24}
                color={Colors.primary}
              />
            }
          />

          <SecurityOptionCard
            id="facelock"
            title={Platform.OS === 'ios' ? 'Face ID' : 'Face unlock'}
            description="Quick & secure. Uses facial recognition on your phone."
            isRecommended={RECOMMENDED_METHOD === 'facelock'}
            isSelected={selectedSecurity === 'facelock'}
            onSelect={selectOption}
            icon={
              <Ionicons name="scan-outline" size={24} color={Colors.primary} />
            }
          />

          <SecurityOptionCard
            id="pattern"
            title="Pattern"
            description="Draw a pattern that only you know. Works on every phone."
            isSelected={selectedSecurity === 'pattern'}
            onSelect={selectOption}
            icon={
              <Ionicons name="apps-outline" size={22} color={Colors.primary} />
            }
          />
        </View>

        {/* Bottom Actions */}
        <View style={styles.bottomSection}>
          {errorMessage ? (
            <View style={styles.errorContainer}>
              <Feather
                name="alert-circle"
                size={14}
                color="#EF4444"
                style={styles.errorIcon}
              />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <CommonBtn
            title="Continue"
            onPress={handleContinue}
            loading={loading}
            disabled={loading}
            backgroundColor={Colors.primary}
            textColor="#FFFFFF"
            height={56}
            borderRadius={28}
            fontSize={RFValue(15)}
          />

          <Text style={styles.securityFooterNote}>
            You can change this anytime in Security.
          </Text>
        </View>
      </ScrollView>

      <PatternSetupModal
        visible={patternSetupVisible}
        onClose={() => setPatternSetupVisible(false)}
        onDone={() => {
          setPatternSetupVisible(false);
          onContinue?.('pattern');
        }}
      />
    </View>
  );
};

export default DeviceSecurityScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 10,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepText: {
    color: Colors.textSecondary,
    fontSize: RFValue(12.5),
    fontFamily: 'Roboto-Medium',
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    marginTop: 6,
    marginBottom: 10,
  },
  progressTrack: {
    flex: 1,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginRight: 12,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
  progressFill50: {
    width: '50%',
  },
  progressText: {
    color: Colors.textSecondary,
    fontSize: RFValue(11.5),
    fontFamily: 'Roboto-SemiBold',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
    paddingBottom: 24,
  },
  headingSection: {
    marginTop: 18,
    marginBottom: 24,
  },
  title: {
    fontSize: RFValue(22),
    fontFamily: 'Roboto-Bold',
    color: Colors.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: RFValue(13),
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: RFValue(18),
  },
  optionsSection: {
    width: '100%',
    gap: 14,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 12,
    paddingHorizontal: 8,
  },
  errorIcon: {
    marginRight: 6,
  },
  errorText: {
    color: '#EF4444',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-Medium',
    textAlign: 'center',
  },
  bottomSection: {
    width: '100%',
    paddingTop: 24,
    marginTop: 'auto',
    alignItems: 'center',
  },
  securityFooterNote: {
    color: Colors.textSecondary,
    fontSize: RFValue(12),
    textAlign: 'center',
    marginTop: 14,
  },
});
