import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Alert,
  ActivityIndicator,
} from 'react-native';
import PatternSetupModal from '../../../components/PatternSetupModal';
import appLockService, { AppLockMethod } from '../../../units/AppLockService';
import useLockMethodSetup from '../../../hooks/useLockMethodSetup';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';

export type UnlockMethodType = 'fingerprint' | 'face' | 'pattern';

/** 'device' (phone screen lock) has no option here, so nothing is pre-selected for it. */
const toUnlockMethodType = (method: AppLockMethod): UnlockMethodType | null =>
  method === 'facelock' ? 'face' : method === 'device' ? null : method;

export interface UnlockMethodScreenProps {
  onBack?: () => void;
  onSave?: (method: UnlockMethodType) => void;
  initialMethod?: UnlockMethodType;
}

export const UnlockMethodScreen: React.FC<UnlockMethodScreenProps> = ({
  onBack,
  onSave,
  initialMethod = 'fingerprint',
}) => {
  const insets = useSafeAreaInsets();
  const [selectedMethod, setSelectedMethod] = useState<UnlockMethodType>(initialMethod);
  const [patternSetupVisible, setPatternSetupVisible] = useState(false);
  const lockSetup = useLockMethodSetup({
    // 'device' comes only from the "Use phone passcode" fallback alert.
    onConfigured: (method) => onSave?.(toUnlockMethodType(method) ?? 'fingerprint'),
  });
  const saving = lockSetup.busy;

  // Show the method that is actually in use on this phone.
  useEffect(() => {
    appLockService.getMethod().then((method) => {
      const type = method ? toUnlockMethodType(method) : null;
      if (type) {
        setSelectedMethod(type);
      }
    });
  }, []);

  // Tell the user if their phone can't do the method they picked (e.g. no face saved).
  useEffect(() => {
    if (lockSetup.error) {
      Alert.alert("Couldn't set up unlock", lockSetup.error);
      lockSetup.clearError();
    }
  }, [lockSetup]);

  const handleSave = async () => {
    if (saving) return;
    if (selectedMethod === 'pattern') {
      // Always draw a (new) pattern; it is saved when confirmed.
      setPatternSetupVisible(true);
      return;
    }
    await lockSetup.setUpBiometric(selectedMethod === 'face' ? 'facelock' : 'fingerprint');
  };

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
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

        <Text style={styles.topBarTitle}>Unlock method</Text>

        <View style={styles.topBarRightPlaceholder} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 100 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.headerSubtitle}>
          Choose how you unlock HosynQ on this phone.
        </Text>

        {/* Options Card */}
        <View style={styles.card}>
          {/* Fingerprint */}
          <TouchableOpacity
            style={styles.optionRow}
            onPress={() => setSelectedMethod('fingerprint')}
            activeOpacity={0.7}
            accessibilityRole="radio"
            accessibilityState={{ selected: selectedMethod === 'fingerprint' }}
          >
            <View
              style={[
                styles.iconBox,
                selectedMethod === 'fingerprint'
                  ? styles.iconBoxActive
                  : styles.iconBoxInactive,
              ]}
            >
              <Feather
                name="eye"
                size={20}
                color={selectedMethod === 'fingerprint' ? '#F0923A' : '#8A97AB'}
              />
            </View>
            <View style={styles.optionInfo}>
              <Text style={styles.optionTitle}>Fingerprint</Text>
              <Text style={styles.optionSubtitle}>
                Uses the fingerprints saved on this phone
              </Text>
            </View>
            <RadioButton selected={selectedMethod === 'fingerprint'} />
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Face unlock */}
          <TouchableOpacity
            style={styles.optionRow}
            onPress={() => setSelectedMethod('face')}
            activeOpacity={0.7}
            accessibilityRole="radio"
            accessibilityState={{ selected: selectedMethod === 'face' }}
          >
            <View
              style={[
                styles.iconBox,
                selectedMethod === 'face'
                  ? styles.iconBoxActive
                  : styles.iconBoxInactive,
              ]}
            >
              <Feather
                name="smile"
                size={20}
                color={selectedMethod === 'face' ? '#F0923A' : '#8A97AB'}
              />
            </View>
            <View style={styles.optionInfo}>
              <Text style={styles.optionTitle}>Face unlock</Text>
              <Text style={styles.optionSubtitle}>If your phone supports it</Text>
            </View>
            <RadioButton selected={selectedMethod === 'face'} />
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Pattern or PIN */}
          <TouchableOpacity
            style={styles.optionRow}
            onPress={() => setSelectedMethod('pattern')}
            activeOpacity={0.7}
            accessibilityRole="radio"
            accessibilityState={{ selected: selectedMethod === 'pattern' }}
          >
            <View
              style={[
                styles.iconBox,
                selectedMethod === 'pattern'
                  ? styles.iconBoxActive
                  : styles.iconBoxInactive,
              ]}
            >
              <Feather
                name="activity"
                size={20}
                color={selectedMethod === 'pattern' ? '#F0923A' : '#8A97AB'}
              />
            </View>
            <View style={styles.optionInfo}>
              <Text style={styles.optionTitle}>Pattern</Text>
              <Text style={styles.optionSubtitle}>A pattern just for HosynQ</Text>
            </View>
            <RadioButton selected={selectedMethod === 'pattern'} />
          </TouchableOpacity>
        </View>

        {/* Security Note Banner */}
        <View style={styles.securityNote}>
          <Feather name="shield" size={18} color="#8A97AB" style={{ marginRight: 12, marginTop: 2 }} />
          <Text style={styles.securityNoteText}>
            HosynQ never sees your fingerprint or face. Your phone checks it.
          </Text>
        </View>
      </ScrollView>

      {/* Floating Bottom Save Button */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 16) + 6 }]}>
        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Save unlock method"
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>Save</Text>
          )}
        </TouchableOpacity>
      </View>

      <PatternSetupModal
        visible={patternSetupVisible}
        onClose={() => setPatternSetupVisible(false)}
        onDone={() => {
          setPatternSetupVisible(false);
          onSave?.('pattern');
        }}
      />
    </View>
  );
};

const RadioButton: React.FC<{ selected: boolean }> = ({ selected }) => (
  <View style={[styles.radioOuter, selected && styles.radioOuterSelected]}>
    {selected && <View style={styles.radioInner} />}
  </View>
);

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
    backgroundColor: '#0B1A2F',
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
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  topBarRightPlaceholder: {
    width: 44,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#8A97AB',
    lineHeight: 20,
    marginBottom: 20,
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 20,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  iconBoxActive: {
    borderColor: '#F0923A',
  },
  iconBoxInactive: {
    borderColor: '#354154',
  },
  optionInfo: {
    flex: 1,
    marginLeft: 14,
    marginRight: 12,
  },
  optionTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  optionSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
  radioOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#354154',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: '#F0923A',
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#F0923A',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 74,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#122440',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 16,
  },
  securityNoteText: {
    flex: 1,
    fontSize: 13,
    color: '#8A97AB',
    lineHeight: 18,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    backgroundColor: '#0B1A2F',
    borderTopWidth: 1,
    borderTopColor: '#1F3352',
  },
  saveBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: '#F0923A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
});
