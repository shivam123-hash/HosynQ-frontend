import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TouchableWithoutFeedback,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import MaterialIcons from '@react-native-vector-icons/material-icons';
import Colors from '../../../units/Colors';
import { PulseReactionsSummary } from '../../../services/pulseServices';
import { FamilyMemberPulse } from './types';
import PulseModalContainer from './PulseModalContainer';
import { ActorPickerList, PulseActorOption } from './ActorPicker';
import {
  getReactionMeta,
  PULSE_REACTIONS,
  reactionApiToUiId,
  reactionUiIdToApi,
} from './pulseApiHelpers';
import { Fonts } from '../../../units';

export interface ReactionPackModalProps {
  visible: boolean;
  asModal?: boolean;
  targetTitle?: string;
  selectedReactionId?: string | null;
  reactionsSummary?: PulseReactionsSummary | null;
  members?: FamilyMemberPulse[];
  onClose: () => void;
  /** memberId is set when an owner/admin reacts for a dependent child. */
  onSelectReaction: (reactionId: string, apiCode: string, memberId?: string) => void;
  onRemoveReaction?: (memberId?: string) => void;
  /**
   * Dependent children I can react for (owner/admin only). When given, the sheet
   * first asks who is reacting: me → normal flow, a child → same API with memberId.
   */
  actors?: FamilyMemberPulse[];
}

export const ReactionPackModal: React.FC<ReactionPackModalProps> = ({
  visible,
  asModal = true,
  targetTitle = 'React to this post',
  selectedReactionId,
  reactionsSummary,
  members = [],
  onClose,
  onSelectReaction,
  onRemoveReaction,
  actors = [],
}) => {
  const insets = useSafeAreaInsets();
  const hasActors = actors.length > 0;
  const [step, setStep] = useState<'who' | 'pick'>(hasActors ? 'who' : 'pick');
  const [actingFor, setActingFor] = useState<FamilyMemberPulse | null>(null);

  useEffect(() => {
    if (visible) {
      setStep(hasActors ? 'who' : 'pick');
      setActingFor(null);
    }
  }, [visible, hasActors]);
  const resolvedInitial =
    reactionApiToUiId(reactionsSummary?.mine || selectedReactionId || '') || '';
  const [selected, setSelected] = useState<string>(resolvedInitial);

  useEffect(() => {
    if (visible) {
      setSelected(
        reactionApiToUiId(reactionsSummary?.mine || selectedReactionId || '') || ''
      );
    }
  }, [visible, reactionsSummary?.mine, selectedReactionId]);

  const handlePick = (id: string, apiCode: string) => {
    if (actingFor) {
      onSelectReaction(id, apiCode, actingFor.id);
    } else {
      setSelected(id);
      onSelectReaction(id, apiCode);
    }
    onClose();
  };

  const countByCode = new Map<string, number>();
  (reactionsSummary?.counts || []).forEach((c) => {
    if (c.reaction) {
      countByCode.set(c.reaction.toUpperCase(), c.count || 0);
    }
  });

  const reactorIds = reactionsSummary?.memberIds || [];
  const totalReactions = reactionsSummary?.total ?? reactorIds.length;
  const memberLookup = new Map(members.map((m) => [m.id, m]));
  const myMember = members.find((m) => m.isYou);

  const visibleReactors =
    reactorIds.length > 0
      ? reactorIds.slice(0, 3).map((mId, idx) => {
          const m = memberLookup.get(mId);
          return {
            id: mId || `r-${idx}`,
            initial: m?.initial || 'M',
            bgColor: m?.bgColor || Colors.avatarNavy,
            name: m?.displayName || m?.name || 'Member',
          };
        })
      : reactionsSummary?.mine && totalReactions > 0
      ? [
          {
            id: myMember?.id || 'you',
            initial: myMember?.initial || 'Y',
            bgColor: myMember?.bgColor || Colors.avatarBrown,
            name: 'You',
          },
        ]
      : [];

  const reactorNames = visibleReactors.map((r) => r.name);
  const extraCount = Math.max(0, totalReactions - reactorNames.length);
  const reactorsCaption =
    totalReactions === 0
      ? 'No reactions yet — be the first!'
      : reactorNames.length > 0 && extraCount > 0
      ? `${reactorNames.join(', ')} and ${extraCount} more reacted`
      : reactorNames.length > 0
      ? `${reactorNames.join(', ')} reacted`
      : `${totalReactions} family reaction${totalReactions === 1 ? '' : 's'}`;

  // For a child we only know whether they reacted (memberIds), not which reaction.
  const childHasReacted = Boolean(actingFor && reactorIds.includes(actingFor.id));
  const hasMine = actingFor ? childHasReacted : Boolean(selected);
  const shownSelected = actingFor ? '' : selected;

  const actorOptions: PulseActorOption[] = [
    {
      key: 'me',
      name: myMember?.name || 'You',
      initial: myMember?.initial || 'Y',
      bgColor: myMember?.bgColor || Colors.avatarBrown,
      textColor: myMember?.textColor,
      isYou: true,
      statusText: selected
        ? `Reacted · ${getReactionMeta(reactionUiIdToApi(selected) || selected).label}`
        : 'Not reacted yet',
      statusTone: selected ? 'done' : 'muted',
    },
    ...actors.map<PulseActorOption>((child) => {
      const reacted = reactorIds.includes(child.id);
      return {
        key: child.id,
        memberId: child.id,
        name: child.name,
        initial: child.initial,
        bgColor: child.bgColor,
        textColor: child.textColor,
        statusText: reacted ? 'Reacted' : 'Not reacted yet',
        statusTone: reacted ? 'done' : 'muted',
      };
    }),
  ];

  const handleChooseActor = (actor: PulseActorOption) => {
    setActingFor(
      actor.memberId ? actors.find((c) => c.id === actor.memberId) || null : null
    );
    setStep('pick');
  };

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
            <View
              style={[
                styles.sheet,
                { paddingBottom: Math.max(insets.bottom + 16, 28) },
              ]}
            >
              <View style={styles.dragHandle} />

              {step === 'who' ? (
                <>
                  <Text style={styles.title}>Who’s reacting?</Text>
                  <Text style={styles.subtitle} numberOfLines={2}>
                    {targetTitle}
                  </Text>
                  <ActorPickerList actors={actorOptions} onSelect={handleChooseActor} />
                </>
              ) : (
              <>
              <View style={styles.titleRow}>
                {hasActors && (
                  <TouchableOpacity
                    onPress={() => setStep('who')}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel="Back to who is reacting"
                    style={styles.backBtn}
                  >
                    <Feather name="chevron-left" size={20} color={Colors.white} />
                  </TouchableOpacity>
                )}
                <Text style={[styles.title, styles.titleInRow]} numberOfLines={1}>
                  {actingFor ? `React as ${actingFor.name}` : 'React'}
                </Text>
              </View>
              <Text style={styles.subtitle} numberOfLines={2}>
                {targetTitle}
              </Text>

              <Text style={styles.sectionKicker}>FAMILY PACK</Text>

              {/* 2x3 Grid */}
              <View style={styles.grid}>
                {PULSE_REACTIONS.map((item) => {
                  const isPicked =
                    shownSelected === item.id ||
                    (Boolean(shownSelected) &&
                      reactionUiIdToApi(shownSelected) === item.apiCode);
                  const countForItem = countByCode.get(item.apiCode) || 0;

                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => handlePick(item.id, item.apiCode)}
                      activeOpacity={0.75}
                      style={[
                        styles.reactionCard,
                        isPicked && {
                          borderWidth: 1.5,
                          borderColor: item.color,
                          backgroundColor: item.tintBg,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                      accessibilityState={{ selected: isPicked }}
                    >
                      {isPicked && (
                        <View
                          style={[
                            styles.selectedCheckDot,
                            { backgroundColor: item.color },
                          ]}
                        >
                          <Feather name="check" size={10} color={Colors.background} />
                        </View>
                      )}

                      {countForItem > 0 && (
                        <View style={styles.cardCountBadge}>
                          <Text style={styles.cardCountText}>{countForItem}</Text>
                        </View>
                      )}

                      <View
                        style={[
                          styles.iconCircle,
                          {
                            backgroundColor: isPicked
                              ? item.tintBg
                              : 'rgba(255, 255, 255, 0.06)',
                          },
                        ]}
                      >
                        {item.iconType === 'material' ? (
                          <MaterialIcons
                            name={item.iconName as any}
                            size={22}
                            color={item.color}
                          />
                        ) : (
                          <Feather
                            name={item.iconName as any}
                            size={22}
                            color={item.color}
                          />
                        )}
                      </View>
                      <Text
                        style={[
                          styles.reactionLabel,
                          isPicked && { color: item.color, fontFamily: Fonts.bold },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Reactors Row */}
              <View style={styles.reactorsRow}>
                {visibleReactors.length > 0 && (
                  <View style={styles.avatarCluster}>
                    {visibleReactors.map((r, idx) => (
                      <View
                        key={r.id}
                        style={[
                          styles.avatarDot,
                          idx > 0 && styles.avatarOverlap,
                          { backgroundColor: r.bgColor },
                        ]}
                      >
                        <Text style={styles.avatarDotText}>{r.initial}</Text>
                      </View>
                    ))}
                  </View>
                )}
                <Text style={styles.reactorsText}>{reactorsCaption}</Text>
              </View>

              {/* Remove reaction link */}
              <TouchableOpacity
                onPress={() => {
                  if (!hasMine) return;
                  if (actingFor) {
                    onRemoveReaction?.(actingFor.id);
                  } else {
                    setSelected('');
                    onRemoveReaction?.();
                  }
                  onClose();
                }}
                disabled={!hasMine}
                activeOpacity={0.7}
                style={[styles.removeBtn, !hasMine && styles.removeBtnDisabled]}
                accessibilityRole="button"
                accessibilityLabel={
                  actingFor ? `Remove ${actingFor.name}'s reaction` : 'Remove my reaction'
                }
                accessibilityState={{ disabled: !hasMine }}
              >
                <Text
                  style={[
                    styles.removeBtnText,
                    hasMine && styles.removeBtnTextActive,
                  ]}
                >
                  {actingFor ? `Remove ${actingFor.name}'s reaction` : 'Remove my reaction'}
                </Text>
              </TouchableOpacity>
              </>
              )}
            </View>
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
    borderColor: Colors.border,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3A4556',
    alignSelf: 'center',
    marginBottom: 16,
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
    fontSize: 22,
    fontFamily: Fonts.bold,
    color: Colors.white,
    textAlign: 'left',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: '#8A97AB',
    textAlign: 'left',
    marginBottom: 20,
  },
  sectionKicker: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    color: '#8A97AB',
    letterSpacing: 0.8,
    textAlign: 'left',
    marginBottom: 14,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    marginBottom: 20,
  },
  reactionCard: {
    width: '31%',
    backgroundColor: '#101F36',
    borderRadius: 20,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    position: 'relative',
  },
  selectedCheckDot: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardCountBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    minWidth: 20,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: '#1B2E4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardCountText: {
    fontSize: 10.5,
    fontFamily: Fonts.bold,
    color: Colors.textLightMuted,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  reactionLabel: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
    color: Colors.white,
    textAlign: 'center',
  },
  reactorsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  avatarCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  avatarDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.cardBackground,
  },
  avatarOverlap: {
    marginLeft: -8,
  },
  avatarDotText: {
    fontSize: 11,
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
  reactorsText: {
    fontSize: 13.5,
    color: '#8A97AB',
  },
  removeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  removeBtnDisabled: {
    opacity: 0.4,
  },
  removeBtnText: {
    fontSize: 14.5,
    fontFamily: Fonts.semiBold,
    color: '#8A97AB',
  },
  removeBtnTextActive: {
    color: Colors.dangerCoral,
  },
});

export default ReactionPackModal;
