import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TouchableWithoutFeedback,
  TextInput,
  Animated,
} from 'react-native';
import { useSwipeDownToClose } from '../../../hooks/useSwipeDownToClose';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import Colors from '../../../units/Colors';
import PulseModalContainer from './PulseModalContainer';
import CircleThreeDotsLoader from '../../../components/CircleThreeDotsLoader';
import { FamilyMemberPulse, MoodType } from './types';
import { ActorPickerList, PulseActorOption } from './ActorPicker';
import { Fonts } from '../../../units';

export interface TodayMoodModalProps {
  visible: boolean;
  asModal?: boolean;
  currentMood?: MoodType;
  currentNote?: string | null;
  saving?: boolean;
  onClose: () => void;
  /** memberId is set when an owner/admin sets a dependent child's mood. */
  onSelectMood: (mood: MoodType, note?: string, memberId?: string) => void | Promise<void>;
  /**
   * Dependent children (with today's mood) the owner/admin can check in for.
   * When given, the sheet first asks whose mood it is.
   */
  actors?: FamilyMemberPulse[];
  /** Me, for the "You" row of that list. */
  myMember?: FamilyMemberPulse;
  /** Open straight on one person: 'me' or a child's memberId. */
  initialActorId?: string | null;
}

const MOOD_MINT_GREEN = '#4CC38A';

const MOODS: {
  id: MoodType;
  label: string;
  iconName: string;
  iconColor: string;
}[] = [
  {
    id: 'great',
    label: 'Great',
    iconName: 'smile',
    iconColor: MOOD_MINT_GREEN,
  },
  {
    id: 'good',
    label: 'Good',
    iconName: 'smile',
    iconColor: MOOD_MINT_GREEN,
  },
  {
    id: 'okay',
    label: 'Okay',
    iconName: 'meh',
    iconColor: Colors.accentYellow,
  },
  {
    id: 'tired',
    label: 'Tired',
    iconName: 'minus-circle',
    iconColor: Colors.accentBlueSoft,
  },
  {
    id: 'stressed',
    label: 'Stressed',
    iconName: 'frown',
    iconColor: Colors.accentRed,
  },
];

export const TodayMoodModal: React.FC<TodayMoodModalProps> = ({
  visible,
  asModal = true,
  currentMood = 'good',
  currentNote = '',
  saving = false,
  onClose,
  onSelectMood,
  actors = [],
  myMember,
  initialActorId = null,
}) => {
  const insets = useSafeAreaInsets();
  const hasActors = actors.length > 0;
  const [step, setStep] = useState<'who' | 'pick'>('pick');
  const [actingFor, setActingFor] = useState<FamilyMemberPulse | null>(null);
  // Swipe the sheet down to close it, as well as tapping outside.
  const { translateY, panHandlers } = useSwipeDownToClose(onClose);
  const [selectedMood, setSelectedMood] = useState<MoodType>(currentMood);
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [note, setNote] = useState(currentNote || '');

  const startFor = (child: FamilyMemberPulse | null) => {
    setActingFor(child);
    if (child) {
      setSelectedMood((child.mood?.type || '') as MoodType);
      setNote(child.mood?.note || '');
    } else {
      if (currentMood) setSelectedMood(currentMood);
      setNote(currentNote || '');
    }
    setShowNoteInput(false);
    setStep('pick');
  };

  useEffect(() => {
    if (!visible) return;
    const child = initialActorId
      ? actors.find((a) => a.id === initialActorId) || null
      : null;
    if (child || initialActorId === 'me' || !hasActors) {
      startFor(child);
    } else {
      setActingFor(null);
      setShowNoteInput(false);
      setStep('who');
    }
    // Reset only when the sheet opens or the person it opens on changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialActorId]);

  // Keep "You" in sync with my saved mood while the sheet is open.
  useEffect(() => {
    if (visible && !actingFor) {
      if (currentMood) setSelectedMood(currentMood);
      setNote(currentNote || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMood, currentNote]);

  const handleSelect = (mood: MoodType) => {
    setSelectedMood(mood);
    onSelectMood(mood, note.trim() || undefined, actingFor?.id);
  };

  const handleSaveNote = () => {
    if (!selectedMood) {
      setShowNoteInput(false);
      return;
    }
    onSelectMood(selectedMood, note.trim(), actingFor?.id);
    setShowNoteInput(false);
  };

  const moodRowStatus = (m?: FamilyMemberPulse['mood']) =>
    m ? `${m.label}${m.note ? ` · “${m.note}”` : ''}` : 'Not checked in yet';

  const actorOptions: PulseActorOption[] = [
    {
      key: 'me',
      name: myMember?.name || 'You',
      initial: myMember?.initial || 'Y',
      bgColor: myMember?.bgColor || Colors.avatarBrown,
      textColor: myMember?.textColor,
      isYou: true,
      statusText: moodRowStatus(
        currentMood && myMember?.mood
          ? { ...myMember.mood, type: currentMood }
          : myMember?.mood
      ),
      statusTone: myMember?.mood ? 'done' : 'muted',
    },
    ...actors.map<PulseActorOption>((child) => ({
      key: child.id,
      memberId: child.id,
      name: child.name,
      initial: child.initial,
      bgColor: child.bgColor,
      textColor: child.textColor,
      statusText: moodRowStatus(child.mood),
      statusTone: child.mood ? 'done' : 'muted',
    })),
  ];

  const childName = actingFor?.name;

  return (
    <PulseModalContainer
      visible={visible}
      asModal={asModal}
      variant="sheet"
      transparent
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback onPress={() => {}}>
            <Animated.View
              {...panHandlers}
              style={[
                styles.sheet,
                { paddingBottom: Math.max(insets.bottom + 16, 28) },
                { transform: [{ translateY }] },
              ]}
            >
              <View style={styles.dragHandle} />

              {step === 'who' ? (
                <>
                  <Text style={styles.title}>Whose mood?</Text>
                  <Text style={styles.subtitle}>
                    Check in for yourself or for a child profile you look after.
                  </Text>
                  <ActorPickerList
                    actors={actorOptions}
                    onSelect={(actor) =>
                      startFor(
                        actor.memberId
                          ? actors.find((c) => c.id === actor.memberId) || null
                          : null
                      )
                    }
                  />
                </>
              ) : (
              <>
              <View style={styles.titleRow}>
                {hasActors && (
                  <TouchableOpacity
                    onPress={() => setStep('who')}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel="Back to whose mood"
                    style={styles.backBtn}
                  >
                    <Feather name="chevron-left" size={20} color={Colors.white} />
                  </TouchableOpacity>
                )}
                <Text style={[styles.title, styles.titleInRow]} numberOfLines={1}>
                  {childName ? `How is ${childName} today?` : 'How are you today?'}
                </Text>
              </View>
              <Text style={styles.subtitle}>
                {childName
                  ? `One tap. Your family sees ${childName}'s mood in Pulse until midnight.`
                  : 'One tap. Your family sees it in Pulse until midnight.'}
              </Text>

              {/* Mood Buttons Row */}
              <View style={styles.moodRow}>
                {MOODS.map((item) => {
                  const isSelected = selectedMood === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => handleSelect(item.id)}
                      activeOpacity={0.7}
                      disabled={saving}
                      style={[
                        styles.moodCard,
                        isSelected && styles.moodCardSelected,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                    >
                      <Feather
                        name={item.iconName as any}
                        size={30}
                        color={item.iconColor}
                        style={styles.moodIcon}
                      />
                      {/* One line, shrinking to fit: "Stressed" broke as "Stresse / d" */}
                      <Text
                        style={[
                          styles.moodLabel,
                          isSelected && styles.moodLabelSelected,
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Confirmation status row */}
              <View style={styles.statusRow}>
                {saving ? (
                  <CircleThreeDotsLoader
                    size={20}
                    dotSize={3.5}
                    color={Colors.primary}
                    style={styles.statusIcon}
                  />
                ) : (
                  <Feather
                    name="check-circle"
                    size={18}
                    color={MOOD_MINT_GREEN}
                    style={styles.statusIcon}
                  />
                )}
                <Text style={styles.statusText}>
                  {saving
                    ? childName
                      ? `Updating ${childName}'s mood with your family...`
                      : 'Updating your mood with your family...'
                    : !selectedMood
                    ? `Pick how ${childName || 'you'} feel${childName ? 's' : ''} today.`
                    : childName
                    ? `Shared as ${childName}'s mood. You can change it any time today.`
                    : 'Shared with your family. You can change it any time today.'}
                </Text>
              </View>

              {/* Add / Edit Note Section */}
              {showNoteInput ? (
                <View style={styles.noteInputContainer}>
                  <TextInput
                    value={note}
                    onChangeText={setNote}
                    placeholder="Add a short note about your day..."
                    placeholderTextColor={Colors.textPlaceholder}
                    style={styles.noteInput}
                    maxLength={140}
                    autoFocus
                  />
                  <TouchableOpacity
                    onPress={handleSaveNote}
                    activeOpacity={0.7}
                    style={styles.saveNoteBtn}
                    disabled={saving}
                  >
                    <Text style={styles.saveNoteBtnText}>Done</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => setShowNoteInput(true)}
                  activeOpacity={0.7}
                  style={styles.addNoteBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Add a note"
                >
                  <Feather
                    name="edit-2"
                    size={16}
                    color={Colors.primary}
                    style={styles.addNoteIcon}
                  />
                  <Text style={styles.addNoteText}>
                    {note.trim() ? `Note: "${note.trim()}"` : 'Add a note'}
                  </Text>
                </TouchableOpacity>
              )}
              </>
              )}
            </Animated.View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </PulseModalContainer>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 11, 18, 0.75)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: '#1E314B',
  },
  dragHandle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3A4B62',
    alignSelf: 'center',
    marginBottom: 20,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  titleInRow: {
    flexShrink: 1,
  },
  backBtn: {
    marginLeft: -4,
    marginBottom: 4,
  },
  title: {
    fontSize: 24,
    fontFamily: Fonts.bold,
    letterSpacing: -0.3,
    color: Colors.white,
    textAlign: 'left',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    color: Colors.textSecondary,
    textAlign: 'left',
    lineHeight: 22,
    marginBottom: 22,
  },
  moodRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 22,
  },
  moodCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 2,
    borderRadius: 20,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: '#1E314B',
  },
  moodCardSelected: {
    borderColor: Colors.primary,
    borderWidth: 2,
    backgroundColor: Colors.cardBackground,
  },
  moodIcon: {
    marginBottom: 10,
  },
  moodLabel: {
    fontSize: 13.5,
    fontFamily: Fonts.medium,
    color: Colors.textSecondary,
  },
  moodLabelSelected: {
    color: Colors.white,
    fontFamily: Fonts.bold,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    paddingHorizontal: 2,
  },
  statusIcon: {
    marginRight: 12,
  },
  statusText: {
    fontSize: 14,
    color: '#C5D2E0',
    lineHeight: 20,
    flex: 1,
  },
  addNoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  addNoteIcon: {
    marginRight: 8,
  },
  addNoteText: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: Colors.primary,
  },
  noteInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  noteInput: {
    flex: 1,
    height: 44,
    fontSize: 14,
    color: Colors.white,
  },
  saveNoteBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  saveNoteBtnText: {
    fontSize: 14,
    fontFamily: Fonts.bold,
    color: Colors.primary,
  },
});

export default TodayMoodModal;
