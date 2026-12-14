import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { useAppDispatch, useAppSelector } from '../../../redux';
import {
  deletePollThunk,
  fetchPollsThunk,
  setSelectedPollLocal,
  voteOnPollThunk,
} from '../../../redux/features/pulse/pulseSlice';
import { isUUID } from '../../../redux/features/lists/listsSlice';
import { FamilyPollsSkeleton } from '../../../components/SkeletonLoader';
import Colors from '../../../units/Colors';
import { PollItem } from './types';
import {
  buildPollVoteActors,
  extractPulseMembersFromFamilyState,
  getManagedDependents,
  isJestTestEnv,
  mapApiPollToUi,
  memberPollChoice,
  nextVoteSelection,
  scheduleAfterTransition,
} from './pulseApiHelpers';
import { ActAsSheet, PulseActorOption } from './ActorPicker';
import PulseModalContainer from './PulseModalContainer';
import PulseDialog, {
  INITIAL_PULSE_DIALOG_STATE,
  PulseDialogState,
} from './PulseDialog';
import { Fonts } from '../../../units';

export interface FamilyPollsModalProps {
  visible: boolean;
  polls?: PollItem[];
  asModal?: boolean;
  onClose: () => void;
  onOpenCreatePoll?: () => void;
  onOpenPollResults?: (poll: PollItem) => void;
}

/** Offline/test copy of what the backend does on PUT vote: replace my choice, recount. */
const applyLocalVote = (poll: PollItem, optionIds: string[]): PollItem => {
  const picked = new Set(optionIds);
  const options = poll.options.map((opt) => {
    const was = Boolean(opt.isUserVoted);
    const now = picked.has(opt.id);
    const votes = Math.max(0, (opt.votes || 0) + (now ? 1 : 0) - (was ? 1 : 0));
    return { ...opt, votes, isUserVoted: now };
  });
  const sum = options.reduce((acc, o) => acc + o.votes, 0);
  return {
    ...poll,
    hasUserVoted: true,
    totalVotes: poll.totalVotes + (poll.hasUserVoted ? 0 : 1),
    options: options.map((o) => ({
      ...o,
      percentage: sum > 0 ? Math.round((o.votes / sum) * 100) : 0,
    })),
  };
};

/** A poll that only some members were picked to vote on. */
const isLimitedPoll = (poll: PollItem): boolean => (poll.voterIds?.length ?? 0) > 0;

const hasPollMeta = (poll: PollItem): boolean =>
  Boolean(poll.allowMultiple) || isLimitedPoll(poll);

/** Small line under the question: "Pick one or more" / "Limited poll · 3 can vote". */
const renderPollMeta = (poll: PollItem, eligibleTotal: number) => {
  if (!hasPollMeta(poll)) return null;
  const limited = isLimitedPoll(poll);
  const notForMe = limited && poll.status === 'active' && poll.canVote === false;
  return (
    <View style={styles.pollMetaBlock}>
      <View style={styles.pollMetaRow}>
        {poll.allowMultiple && (
          <View style={styles.pollMetaItem}>
            <Feather name="check-square" size={12} color="#8FA0B5" />
            <Text style={styles.pollMetaText}>Pick one or more</Text>
          </View>
        )}
        {limited && (
          <View style={styles.pollMetaItem}>
            <Feather name="lock" size={12} color="#8FA0B5" />
            <Text style={styles.pollMetaText}>
              {`Limited poll · ${eligibleTotal} can vote`}
            </Text>
          </View>
        )}
      </View>
      {notForMe && (
        <View style={styles.limitedNotice}>
          <Feather name="info" size={13} color={Colors.primary} />
          <Text style={styles.limitedNoticeText}>
            This poll is limited to selected members. You can see the results, but can’t vote.
          </Text>
        </View>
      )}
    </View>
  );
};

export const FamilyPollsModal: React.FC<FamilyPollsModalProps> = ({
  visible,
  polls: pollsProp,
  asModal = true,
  onClose,
  onOpenCreatePoll,
  onOpenPollResults,
}) => {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const pulseState = useAppSelector((state) => state.pulse);
  const familyState = useAppSelector((state) => state.family);
  const isTestEnv = isJestTestEnv();

  const [activeTab, setActiveTab] = useState<'active' | 'closed'>('active');
  const [localTestPolls, setLocalTestPolls] = useState<PollItem[]>(pollsProp || []);
  // Poll id that just refused to drop its last choice (backend needs at least one).
  const [keepOneHintPollId, setKeepOneHintPollId] = useState<string | null>(null);
  // Owner/admin tapped an option: ask who is voting (me or a dependent child).
  const [actAs, setActAs] = useState<{ poll: PollItem; optionId: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [dialog, setDialog] = useState<PulseDialogState>(INITIAL_PULSE_DIALOG_STATE);

  useEffect(() => {
    if (pollsProp) {
      setLocalTestPolls(pollsProp);
    }
  }, [pollsProp]);

  const members = useMemo(
    () => extractPulseMembersFromFamilyState(familyState),
    [familyState]
  );
  const myMemberId = useMemo(() => {
    const me = members.find((m) => m.isYou);
    return (
      me?.id ||
      familyState?.basicFamilyData?.family?.myMemberId ||
      familyState?.myFamilyData?.family?.myMemberId ||
      null
    );
  }, [members, familyState]);
  const memberLookup = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );
  const managedDependents = useMemo(
    () => getManagedDependents(familyState, members),
    [familyState, members]
  );
  const myMember = useMemo(() => members.find((m) => m.isYou), [members]);

  const loadPolls = useCallback(
    async (tab: 'active' | 'closed', before?: string) => {
      if (pollsProp || isTestEnv) return;
      try {
        await dispatch(
          fetchPollsThunk({
            status: tab === 'closed' ? 'CLOSED' : 'ACTIVE',
            limit: 30,
            before,
          })
        ).unwrap();
      } catch {
        // Error surfaced in slice
      }
    },
    [dispatch, pollsProp, isTestEnv]
  );

  useEffect(() => {
    if (visible && !pollsProp && !isTestEnv) {
      return scheduleAfterTransition(() => {
        loadPolls(activeTab);
      });
    }
  }, [visible, activeTab, pollsProp, isTestEnv, loadPolls]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadPolls(activeTab);
    setRefreshing(false);
  }, [activeTab, loadPolls]);

  const rawList =
    activeTab === 'closed' ? pulseState.closedPolls : pulseState.activePolls;
  const apiPolls = useMemo(
    () => (rawList || []).map((p) => mapApiPollToUi(p, memberLookup, myMemberId)),
    [rawList, memberLookup, myMemberId]
  );

  const displayPolls = pollsProp
    ? localTestPolls.filter((p) => p.status === activeTab)
    : apiPolls;

  const activeCount = pollsProp
    ? localTestPolls.filter((p) => p.status === 'active').length
    : pulseState.pollCounts.active || pulseState.activePolls.length;
  const closedCount = pollsProp
    ? localTestPolls.filter((p) => p.status === 'closed').length
    : pulseState.pollCounts.closed || pulseState.closedPolls.length;

  const submitVote = async (
    poll: PollItem,
    optionIds: string[],
    memberId?: string
  ) => {
    if (memberId) {
      if (pollsProp || isTestEnv || !isUUID(poll.id)) return;
      try {
        // Same PUT with memberId: replaces that child's earlier choice.
        await dispatch(
          voteOnPollThunk({ pollId: poll.id, optionIds, memberId })
        ).unwrap();
      } catch (err: any) {
        setDialog({
          visible: true,
          type: 'danger',
          iconName: 'alert-circle',
          title: 'Vote not recorded',
          description: typeof err === 'string' ? err : 'Please try again.',
          primaryButtonText: 'OK',
          secondaryButtonText: '',
        });
      }
      return;
    }
    if (pollsProp || isTestEnv || !isUUID(poll.id)) {
      setLocalTestPolls((prev) =>
        prev.map((p) => (p.id === poll.id ? applyLocalVote(p, optionIds) : p))
      );
      return;
    }

    try {
      // Same PUT as the first vote: the backend replaces the earlier choice.
      await dispatch(voteOnPollThunk({ pollId: poll.id, optionIds })).unwrap();
    } catch (err: any) {
      setDialog({
        visible: true,
        type: 'danger',
        iconName: 'alert-circle',
        title: 'Vote not recorded',
        description: typeof err === 'string' ? err : 'Please try again.',
        primaryButtonText: 'OK',
        secondaryButtonText: '',
      });
    }
  };

  /** WhatsApp-style: tap to vote, tap another to change it, any time until the poll closes. */
  const voteWith = (
    poll: PollItem,
    optionId: string,
    current: string[],
    memberId?: string
  ) => {
    const next = nextVoteSelection(poll.allowMultiple, current, optionId);
    if (next === 'keep-one') {
      setKeepOneHintPollId(poll.id);
      return;
    }
    if (!next) return;
    setKeepOneHintPollId(null);
    submitVote(poll, next, memberId);
  };

  const handleSelectOption = (poll: PollItem, optionId: string) => {
    if (poll.status === 'closed') return;
    // Owner/admin with dependent children: choose who this vote is for first.
    if (managedDependents.length > 0) {
      setActAs({ poll, optionId });
      return;
    }
    if (poll.canVote === false) return;
    const current = poll.options.filter((o) => o.isUserVoted).map((o) => o.id);
    voteWith(poll, optionId, current);
  };

  const handleActorChosen = (actor: PulseActorOption) => {
    if (!actAs) return;
    const { poll, optionId } = actAs;
    setActAs(null);
    if (!actor.memberId) {
      const current = poll.options.filter((o) => o.isUserVoted).map((o) => o.id);
      voteWith(poll, optionId, current);
      return;
    }
    voteWith(poll, optionId, memberPollChoice(poll, actor.memberId), actor.memberId);
  };

  const handleDeletePoll = (poll: PollItem) => {
    setDialog({
      visible: true,
      type: 'danger',
      title: 'Delete poll?',
      description: `Remove “${poll.question}” for the family?`,
      primaryButtonText: 'Delete',
      secondaryButtonText: 'Cancel',
      onConfirm: async () => {
        if (pollsProp || isTestEnv || !isUUID(poll.id)) {
          setLocalTestPolls((prev) => prev.filter((p) => p.id !== poll.id));
          setDialog(INITIAL_PULSE_DIALOG_STATE);
          return;
        }
        setDialog((prev) => ({ ...prev, loading: true }));
        try {
          await dispatch(deletePollThunk(poll.id)).unwrap();
          setDialog(INITIAL_PULSE_DIALOG_STATE);
        } catch (err: any) {
          setDialog({
            visible: true,
            type: 'danger',
            iconName: 'alert-circle',
            title: 'Delete failed',
            description: typeof err === 'string' ? err : 'Please try again.',
            primaryButtonText: 'OK',
            secondaryButtonText: '',
          });
        }
      },
    });
  };

  const openPollDetail = (poll: PollItem) => {
    const rawMatch = rawList.find((r) => r.id === poll.id) || null;
    if (rawMatch) {
      dispatch(setSelectedPollLocal(rawMatch));
    }
    onOpenPollResults?.(poll);
  };

  const nextCursor =
    activeTab === 'closed'
      ? pulseState.closedPollsNextCursor
      : pulseState.activePollsNextCursor;

  const hasLoadedActiveTab =
    activeTab === 'closed'
      ? pulseState.hasLoadedClosedPolls
      : pulseState.hasLoadedActivePolls;
  const showSkeleton =
    !pollsProp &&
    !isTestEnv &&
    !refreshing &&
    (pulseState.loadingPolls || !hasLoadedActiveTab);

  return (
    <PulseModalContainer
      visible={visible}
      asModal={asModal}
      variant="push"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { paddingTop: Math.max(insets.top, 16) }]}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={onClose}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Feather name="chevron-left" size={24} color={Colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Family polls</Text>
          <View style={styles.headerRightSpacer} />
        </View>

        {/* Tabs */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[
              styles.tabButton,
              activeTab === 'active' && styles.tabButtonActive,
            ]}
            onPress={() => setActiveTab('active')}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'active' && styles.tabTextActive,
              ]}
            >
              {activeCount > 0 ? `Active · ${activeCount}` : 'Active'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabButton,
              activeTab === 'closed' && styles.tabButtonActive,
            ]}
            onPress={() => setActiveTab('closed')}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === 'closed' && styles.tabTextActive,
              ]}
            >
              {closedCount > 0 ? `Closed · ${closedCount}` : 'Closed'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 90 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
        >
          {showSkeleton ? (
            <FamilyPollsSkeleton />
          ) : displayPolls.length === 0 ? (
            <View style={styles.emptyCard}>
              <Feather
                name="bar-chart-2"
                size={28}
                color={Colors.primary}
                style={{ marginBottom: 10 }}
              />
              <Text style={styles.emptyTitle}>
                {activeTab === 'active' ? 'No active polls' : 'No closed polls'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {activeTab === 'active'
                  ? 'Ask your family a question to decide weekend plans together.'
                  : 'Completed polls and their winning choices will appear here.'}
              </Text>
            </View>
          ) : (
            displayPolls.map((poll) => {
              const eligibleTotal =
                poll.eligibleCount || Math.max(members.length, 1);
              const isClosed = poll.status === 'closed';
              const canPick =
                !isClosed && (poll.canVote !== false || managedDependents.length > 0);
              const maxVotes = Math.max(0, ...poll.options.map((o) => o.votes || 0));
              const leaders = new Set(
                maxVotes > 0
                  ? poll.options.filter((o) => (o.votes || 0) === maxVotes).map((o) => o.id)
                  : []
              );

              return (
                <TouchableOpacity
                  key={poll.id}
                  style={[styles.card, canPick && !poll.hasUserVoted && styles.cardNeedsVote]}
                  onPress={() => openPollDetail(poll)}
                  activeOpacity={0.92}
                  accessibilityLabel={`Poll: ${poll.question}`}
                >
                  <View style={styles.cardTopRow}>
                    <View style={styles.authorGroup}>
                      <View style={[styles.authorAvatar, { backgroundColor: poll.authorColor }]}>
                        <Text style={styles.authorAvatarText}>{poll.authorInitial}</Text>
                      </View>
                      <Text style={styles.authorText} numberOfLines={1}>
                        Asked by {poll.authorName} · {poll.timeText}
                      </Text>
                    </View>

                    <View style={styles.cardTopActions}>
                      {isClosed ? (
                        <View style={styles.closedBadge}>
                          <Text style={styles.closedBadgeText}>Closed</Text>
                        </View>
                      ) : poll.hasUserVoted ? (
                        <View style={styles.votedBadge}>
                          <Text style={styles.votedBadgeText}>You voted</Text>
                        </View>
                      ) : canPick ? (
                        <View style={styles.voteNowBadge}>
                          <Text style={styles.voteNowBadgeText}>Vote now</Text>
                        </View>
                      ) : null}
                      {poll.canManage && (
                        <TouchableOpacity
                          onPress={() => handleDeletePoll(poll)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete poll ${poll.question}`}
                        >
                          <Feather name="trash-2" size={15} color={Colors.dangerCoral} />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  <Text style={[styles.pollQuestion, hasPollMeta(poll) && styles.pollQuestionTight]}>
                    {poll.question}
                  </Text>
                  {renderPollMeta(poll, eligibleTotal)}

                  <View style={styles.pollOptionsList}>
                    {poll.options.map((opt) => {
                      const mine = Boolean(opt.isUserVoted);
                      const leading = leaders.has(opt.id);
                      const voters = (opt.voterInitials || []).slice(0, 3);
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          style={[styles.pollOptionRow, mine && styles.pollOptionRowMine]}
                          onPress={() => handleSelectOption(poll, opt.id)}
                          disabled={!canPick}
                          activeOpacity={0.7}
                          accessibilityRole={poll.allowMultiple ? 'checkbox' : 'radio'}
                          accessibilityState={{ checked: mine, disabled: !canPick }}
                          accessibilityLabel={`${opt.text}, ${opt.votes} vote${opt.votes === 1 ? '' : 's'}`}
                        >
                          <View style={styles.pollOptionTopRow}>
                            {canPick || mine ? (
                              <View
                                style={[
                                  poll.allowMultiple ? styles.checkBox : styles.radioCircle,
                                  mine && (poll.allowMultiple ? styles.checkBoxOn : styles.radioCircleSelected),
                                ]}
                              >
                                {mine &&
                                  (poll.allowMultiple ? (
                                    <Feather name="check" size={12} color={Colors.white} />
                                  ) : (
                                    <View style={styles.radioInnerDot} />
                                  ))}
                              </View>
                            ) : null}
                            <Text
                              style={[styles.pollOptionText, leading && styles.pollOptionTextLeading]}
                              numberOfLines={2}
                            >
                              {opt.text}
                            </Text>
                            {voters.length > 0 && (
                              <View style={styles.optionVoters}>
                                {voters.map((v, idx) => (
                                  <View
                                    key={`${opt.id}-v-${idx}`}
                                    style={[
                                      styles.optionVoterDot,
                                      idx > 0 && styles.optionVoterDotOverlap,
                                      { backgroundColor: v.bgColor },
                                    ]}
                                  >
                                    <Text style={styles.optionVoterText}>{v.initial}</Text>
                                  </View>
                                ))}
                              </View>
                            )}
                            <Text style={[styles.pollOptionCount, mine && styles.pollOptionCountMine]}>
                              {opt.votes || 0}
                            </Text>
                          </View>
                          <View style={styles.pollBarTrack}>
                            <View
                              style={[
                                styles.pollBarFill,
                                mine ? styles.pollBarMine : styles.pollBarOthers,
                                { width: `${Math.min(100, opt.percentage || 0)}%` },
                              ]}
                            />
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {keepOneHintPollId === poll.id && (
                    <Text style={styles.keepOneHint}>Keep at least one choice selected.</Text>
                  )}

                  <View style={styles.cardFooterRow}>
                    <Text style={styles.footerInfoText} numberOfLines={2}>
                      {`${poll.totalVotes} of ${eligibleTotal} voted · ${poll.closesText}`}
                    </Text>
                    <View style={styles.viewResultsLink}>
                      <Text style={styles.viewResultsText}>
                        {canPick && poll.hasUserVoted ? 'Tap to change · Results' : 'Results'}
                      </Text>
                      <Feather name="chevron-right" size={14} color={Colors.primary} />
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}

          {!pollsProp && nextCursor && (
            <TouchableOpacity
              style={styles.loadMoreBtn}
              onPress={() => loadPolls(activeTab, nextCursor)}
              activeOpacity={0.75}
            >
              <Text style={styles.loadMoreText}>Load more polls</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

        {/* Bottom CTA Button */}
        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <TouchableOpacity
            style={styles.createPollButton}
            onPress={onOpenCreatePoll}
            activeOpacity={0.85}
          >
            <Feather
              name="plus"
              size={18}
              color={Colors.white}
              style={styles.createPollIcon}
            />
            <Text style={styles.createPollButtonText}>Create poll</Text>
          </TouchableOpacity>
        </View>

        <ActAsSheet
          visible={Boolean(actAs)}
          title="Who is voting?"
          subtitle={
            actAs
              ? `“${
                  actAs.poll.options.find((o) => o.id === actAs.optionId)?.text || ''
                }” · ${actAs.poll.question}`
              : undefined
          }
          actors={
            actAs ? buildPollVoteActors(actAs.poll, myMember, managedDependents) : []
          }
          onSelect={handleActorChosen}
          onClose={() => setActAs(null)}
        />

        <PulseDialog
          dialog={dialog}
          onClose={() => setDialog(INITIAL_PULSE_DIALOG_STATE)}
        />
      </View>
    </PulseModalContainer>
  );
};

const styles = StyleSheet.create({
  inlineOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    elevation: 20,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: Colors.white,
    letterSpacing: -0.2,
  },
  headerRightSpacer: {
    width: 44,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.cardBackground,
    borderRadius: 24,
    marginHorizontal: 20,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tabButton: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: {
    backgroundColor: Colors.primary,
  },
  tabText: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: Colors.textSecondary,
  },
  tabTextActive: {
    color: Colors.black,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 16,
  },
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  cardNeedsVote: {
    borderColor: 'rgba(240, 145, 58, 0.45)',
  },
  cardTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  closedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(143, 160, 181, 0.16)',
  },
  closedBadgeText: {
    color: '#A9B6C7',
    fontSize: 12,
    fontFamily: Fonts.semiBold,
  },
  pollOptionsList: {
    gap: 10,
  },
  pollOptionRow: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#25385A',
    backgroundColor: 'rgba(10, 20, 36, 0.35)',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
  },
  pollOptionRowMine: {
    borderColor: 'rgba(240, 145, 58, 0.55)',
    backgroundColor: 'rgba(240, 145, 58, 0.08)',
  },
  pollOptionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  pollOptionText: {
    flex: 1,
    color: '#DCE4EE',
    fontSize: 15,
    fontFamily: Fonts.medium,
  },
  pollOptionTextLeading: {
    color: Colors.white,
    fontFamily: Fonts.bold,
  },
  pollOptionCount: {
    minWidth: 18,
    textAlign: 'right',
    color: '#A9B6C7',
    fontSize: 14,
    fontFamily: Fonts.bold,
    marginLeft: 8,
  },
  pollOptionCountMine: {
    color: Colors.primary,
  },
  optionVoters: {
    flexDirection: 'row',
    marginLeft: 8,
  },
  optionVoterDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.cardBackground,
  },
  optionVoterDotOverlap: {
    marginLeft: -7,
  },
  optionVoterText: {
    color: Colors.white,
    fontSize: 9,
    fontFamily: Fonts.bold,
  },
  pollBarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(143, 160, 181, 0.14)',
    overflow: 'hidden',
  },
  pollBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  pollBarMine: {
    backgroundColor: Colors.primary,
  },
  // Other people's votes: a clear slate grey, visible on the dark card.
  pollBarOthers: {
    backgroundColor: '#7D8DA6',
  },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkBoxOn: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  keepOneHint: {
    color: Colors.primary,
    fontSize: 12,
    fontFamily: Fonts.medium,
    marginTop: 8,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    gap: 10,
  },
  viewResultsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewResultsText: {
    color: Colors.primary,
    fontSize: 12.5,
    fontFamily: Fonts.semiBold,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  authorGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  authorAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  authorAvatarText: {
    color: Colors.white,
    fontSize: 12,
    fontFamily: Fonts.bold,
  },
  authorText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontFamily: Fonts.medium,
    flexShrink: 1,
  },
  votedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.accentTeal,
  },
  votedBadgeText: {
    color: Colors.accentTeal,
    fontSize: 12,
    fontFamily: Fonts.semiBold,
  },
  voteNowBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  voteNowBadgeText: {
    color: Colors.primary,
    fontSize: 12,
    fontFamily: Fonts.bold,
  },
  pollQuestion: {
    fontSize: 15,
    fontFamily: Fonts.semiBold,
    color: Colors.white,
    marginBottom: 16,
    lineHeight: 22,
  },
  pollQuestionTight: {
    marginBottom: 6,
  },
  pollMetaBlock: {
    marginBottom: 14,
    gap: 8,
  },
  pollMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 4,
  },
  pollMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pollMetaText: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: '#8FA0B5',
  },
  limitedNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(240, 145, 58, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(240, 145, 58, 0.35)',
  },
  limitedNoticeText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: Fonts.medium,
    color: '#E8C7A6',
  },
  footerInfoText: {
    flex: 1,
    color: Colors.textSecondary,
    fontSize: 12,
    fontFamily: Fonts.medium,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  radioCircleSelected: {
    borderColor: Colors.primary,
  },
  radioInnerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },
  emptyCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 24,
    alignItems: 'center',
    marginTop: 12,
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: Fonts.bold,
    color: Colors.white,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  loadMoreBtn: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#3A4556',
  },
  loadMoreText: {
    color: Colors.primary,
    fontSize: 13.5,
    fontFamily: Fonts.semiBold,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  createPollButton: {
    height: 52,
    backgroundColor: Colors.primary,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createPollIcon: {
    marginRight: 8,
  },
  createPollButtonText: {
    color: Colors.white,
    fontSize: 16,
    fontFamily: Fonts.bold,
  },
});

export default FamilyPollsModal;
