import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TouchableWithoutFeedback,
  Animated,
  Easing,
  BackHandler,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import type { FamilyMemberItem } from './MembersModal';
import { Fonts } from '../../../units';

export interface ChildProfileActionModalProps {
  visible: boolean;
  member?: FamilyMemberItem | null;
  onClose: () => void;
  onCompleteProfile: (member: FamilyMemberItem) => void;
}

/**
 * Owner-only sheet shown when tapping a child (DEPENDENT_CHILD_PROFILE) card.
 * Children have no phone/app account, so the owner fills their 5-step
 * Life Profile on their behalf from here.
 *
 * Rendered as an in-tree overlay (NOT a native <Modal>): it often sits inside
 * the Family Hub's native Modal, and a nested native Modal dismissing during
 * navigation leaves a black screen on iOS. It must be the last child of a
 * full-screen container.
 */
export const ChildProfileActionModal: React.FC<ChildProfileActionModalProps> = ({
  visible,
  member,
  onClose,
  onCompleteProfile,
}) => {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const progressAnim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  // Keep showing the last member while the sheet animates out.
  const lastMemberRef = useRef<FamilyMemberItem | null>(member ?? null);
  if (member) lastMemberRef.current = member;
  const shownMember = member ?? lastMemberRef.current;
  // Set when the user chose "Complete": hide instantly, no exit animation,
  // so the next screen appears directly.
  const skipExitAnimationRef = useRef(false);

  useEffect(() => {
    if (visible) {
      skipExitAnimationRef.current = false;
      setMounted(true);
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (skipExitAnimationRef.current) {
      progressAnim.setValue(0);
      setMounted(false);
    } else {
      Animated.timing(progressAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, progressAnim]);

  // Android hardware back closes the sheet.
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  const childName = shownMember?.name?.replace(/\s*\(you\)/i, '') || 'Child';
  const progress = Math.min(
    Math.max(Math.round(shownMember?.lifeProfileProgress ?? 0), 0),
    100
  );
  const isComplete = progress >= 100;

  const handleCompletePress = () => {
    if (!shownMember || !visible) return;
    skipExitAnimationRef.current = true;
    onClose();
    onCompleteProfile(shownMember);
  };

  if (!mounted) return null;

  const translateY = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [320, 0],
  });

  return (
    <View style={styles.root} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View style={[styles.sheetOverlay, { opacity: progressAnim }]}>
        <TouchableWithoutFeedback
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss modal"
        >
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>
      </Animated.View>

      <Animated.View
        style={[styles.sheetPosition, { transform: [{ translateY }] }]}
      >
        <View
          style={[
            styles.sheetContainer,
            { paddingBottom: Math.max(insets.bottom, 20) + 12 },
          ]}
        >
          <View style={styles.handle} />

          {/* Child summary */}
          <View style={styles.headerRow}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: shownMember?.avatarBg || '#1F3A66' },
              ]}
            >
              <Text style={styles.avatarText}>{shownMember?.initials || 'C'}</Text>
            </View>
            <View style={styles.headerInfo}>
              <Text style={styles.title} numberOfLines={1}>
                {childName}
              </Text>
              <Text style={styles.subtitle}>
                {`Child profile · ${progress}% complete`}
              </Text>
            </View>
          </View>

          {/* Progress */}
          <View style={styles.progressCard}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress}%` }]} />
            </View>
            <Text style={styles.progressHint}>
              {`${childName} doesn’t have the app, so you can fill in their Life Profile — personal info, documents, health, vaccination and interests.`}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={handleCompletePress}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={`Complete the profile of ${childName}`}
          >
            <Feather name="user-check" size={18} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>
              {isComplete
                ? `View ${childName}’s profile`
                : `Complete the profile of ${childName}`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={onClose}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
          >
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
};

export default ChildProfileActionModal;

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    elevation: 1000,
  },
  sheetOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  sheetPosition: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheetContainer: {
    backgroundColor: '#0B1A2F',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: '#1F3352',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#27384E',
    alignSelf: 'center',
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
  },
  headerInfo: {
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 13,
    color: '#8A9BAE',
    marginTop: 2,
  },
  progressCard: {
    backgroundColor: '#11223A',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 16,
    marginBottom: 16,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#F0913A',
  },
  progressHint: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#8A9BAE',
  },
  primaryButton: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F0913A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryButtonText: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: '#FFFFFF',
  },
  secondaryButton: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontSize: 15,
    fontFamily: Fonts.semiBold,
    color: '#8A9BAE',
  },
});
