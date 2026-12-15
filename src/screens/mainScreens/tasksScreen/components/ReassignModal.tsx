import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Switch } from 'react-native';
import { useAppSelector } from '../../../../redux';
import AppBottomSheet from '../../../../components/AppBottomSheet';
import Colors from '../../../../units/Colors';
import Spacing from '../../../../units/Spacing';
import BorderRadius from '../../../../units/BorderRadius';
import Typography from '../../../../units/Typography';
import tasksServices, { WorkloadMemberData } from '../../../../services/tasksServices';
import { isUUID } from '../taskApiHelpers';
import { Fonts } from '../../../../units';
import { resolveAvatarColorOrUndefined } from '../../../../units/avatarColors';

export interface ReassignModalProps {
  visible: boolean;
  taskTitle: string;
  currentAssignee?: string;
  onClose: () => void;
  onSelectAssignee: (memberId: string, memberName?: string) => void;
  members?: ReassignMemberOption[];
}

const MEMBER_ORDER = ['priya', 'rohan', 'dadi', 'anaya', 'aarav'];

const AVATAR_COLORS: Record<string, { bg: string; text: string }> = {
  priya: { bg: Colors.avatarBrown, text: Colors.avatarBrownText },
  rohan: { bg: Colors.avatarNavy, text: Colors.avatarNavyText },
  dadi: { bg: Colors.avatarGreen, text: Colors.avatarGreenText },
  anaya: { bg: Colors.avatarWine, text: Colors.avatarWineText },
  aarav: { bg: Colors.avatarOlive, text: Colors.avatarOliveText },
};

export interface ReassignMemberOption {
  id: string;
  name: string;
  initial: string;
  avatarBg: string;
  avatarColor: string;
  taskCount: number;
  isChild: boolean;
  /** The signed-in user. */
  isYou?: boolean;
  /** Real name when `name` is a label such as "You (Arti)". */
  realName?: string;
}

/** Filter-only entries such as "Everyone" are not people a task can go to. */
const PSEUDO_MEMBER_IDS = new Set(['everyone', 'all']);

const ReassignModal: React.FC<ReassignModalProps> = ({
  visible,
  taskTitle,
  currentAssignee = 'Priya',
  onClose,
  onSelectAssignee,
  members: propMembers,
}) => {
  const familyMembers = useAppSelector(
    (state) =>
      ((state.family.myFamilyData?.family as any)?.members as any[]) ||
      ((state.family.myFamilyData as any)?.members as any[]) ||
      ((state.family.family as any)?.members as any[]) ||
      []
  );

  const myMemberId = useAppSelector(
    (state) =>
      state.family.myMemberId ||
      state.family.myFamilyData?.family?.myMemberId ||
      state.family.family?.myMemberId ||
      null
  );
  const myName = useAppSelector((state) => (state as any).auth?.user?.fullName as string | undefined);

  const [workloadMembers, setWorkloadMembers] = useState<WorkloadMemberData[]>([]);

  useEffect(() => {
    if (visible) {
      tasksServices
        .getWorkload()
        .then((res) => {
          if (res?.members && res.members.length > 0) {
            setWorkloadMembers(res.members);
          }
        })
        .catch(() => {
        });
    }
  }, [visible]);

  const allMembers: ReassignMemberOption[] = useMemo(() => {
    if (propMembers && propMembers.length > 0) {
      return propMembers;
    }
    if (workloadMembers && workloadMembers.length > 0) {
      return workloadMembers.map((wm) => ({
        id: wm.memberId,
        name: wm.fullName,
        initial: ((wm.fullName || 'M').trim()[0] || 'M').toUpperCase(),
        avatarBg: resolveAvatarColorOrUndefined(wm.avatarColor) || Colors.primary,
        avatarColor: Colors.white,
        taskCount: wm.activeTasksCount ?? 0,
        isChild: false,
      }));
    }
    if (familyMembers && familyMembers.length > 0) {
      return familyMembers.map((m: any) => ({
        id: m.memberId || m.id,
        name: m.fullName || m.name || (m.isYou ? 'You' : 'Member'),
        initial: ((m.fullName || m.name || 'M').trim()[0] || 'M').toUpperCase(),
        avatarBg: resolveAvatarColorOrUndefined(m.avatarColor) || Colors.primary,
        avatarColor: Colors.white,
        taskCount: 1,
        isYou: Boolean(m.isYou),
        isChild:
          m.role === 'CHILD' ||
          m.role === 'DEPENDENT_CHILD_PROFILE' ||
          m.relationship === 'DAUGHTER' ||
          m.relationship === 'SON' ||
          m.relationship === 'CHILD',
      }));
    }
    return [
      {
        id: 'you',
        name: 'You',
        initial: 'Y',
        avatarBg: Colors.primary,
        avatarColor: Colors.white,
        taskCount: 1,
        isChild: false,
      },
    ];
  }, [propMembers, workloadMembers, familyMembers]);

  // Real people only ("Everyone" is a filter, not an assignee).
  const members = useMemo(
    () => allMembers.filter((m) => !PSEUDO_MEMBER_IDS.has(String(m.id).toLowerCase())),
    [allMembers]
  );

  const isMe = (m: ReassignMemberOption) =>
    Boolean(m.isYou) ||
    (!!myMemberId && m.id === myMemberId) ||
    m.name.toLowerCase() === 'you' ||
    m.name.toLowerCase().startsWith('you (') ||
    (!!myName && (m.realName || m.name).toLowerCase() === myName.toLowerCase());

  /** Whether this member is the task's assignee right now. */
  const isCurrentAssignee = (m: ReassignMemberOption) => {
    const current = (currentAssignee || '').trim().toLowerCase();
    if (!current) return false;
    if (current === 'you' || current.startsWith('you (')) return isMe(m);
    return (
      m.id.toLowerCase() === current ||
      m.name.toLowerCase() === current ||
      (m.realName || '').toLowerCase() === current
    );
  };

  /** Default choice: the first person who isn't already assigned. */
  const defaultSelectionId = () =>
    (members.find((m) => !isCurrentAssignee(m)) || members[0])?.id || 'you';

  const [selectedId, setSelectedId] = useState<string>(defaultSelectionId);
  const [notifyAssignee, setNotifyAssignee] = useState(true);

  // Each time the sheet opens, start from a fresh default for this task.
  useEffect(() => {
    if (visible) {
      setSelectedId(defaultSelectionId());
    }
    // Only on open / when the task's assignee changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, currentAssignee]);

  // Member list changed (e.g. workload loaded) and the choice is gone: pick again.
  useEffect(() => {
    if (members.length > 0 && !members.some((m) => m.id === selectedId)) {
      setSelectedId(defaultSelectionId());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, selectedId]);

  const selectedMember =
    members.find((m: ReassignMemberOption) => m.id === selectedId) ||
    members[0] || {
      id: 'rohan',
      name: 'Rohan',
      initial: 'R',
      avatarBg: Colors.avatarNavy,
      avatarColor: Colors.avatarNavyText,
      taskCount: 1,
      isChild: false,
    };

  const handleConfirm = () => {
    onSelectAssignee(selectedMember.id, selectedMember.name);
    onClose();
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="Reassign task"
      subtitle={taskTitle}
      primaryButtonText={`Reassign to ${selectedMember.name}`}
      onPrimaryPress={handleConfirm}
      secondaryButtonText="Cancel"
      onSecondaryPress={onClose}
    >
      {/* Family Members List Card */}
      <View style={styles.membersCard}>
        {members.map((m: ReassignMemberOption, index: number) => {
          const isSelected = selectedId === m.id;
          const isLast = index === members.length - 1;
          const isCurrentlyAssigned = isCurrentAssignee(m);
          const isChild = Boolean(m.isChild);

          const taskCount = m.taskCount || 1;
          const taskCountText = `${taskCount} task${taskCount === 1 ? '' : 's'} this week`;
          const subtitleText = isCurrentlyAssigned
            ? `Assigned now · ${taskCountText}`
            : isChild
            ? `Child · ${taskCountText}`
            : taskCountText;

          const colors = AVATAR_COLORS[m.id] || {
            bg: m.avatarBg,
            text: m.avatarColor,
          };

          return (
            <TouchableOpacity
              key={m.id}
              style={[
                styles.memberRow,
                isSelected && styles.memberRowSelected,
                !isLast && styles.rowDivider,
              ]}
              onPress={() => setSelectedId(m.id)}
              activeOpacity={0.7}
            >
              <View style={[styles.avatar, { backgroundColor: colors.bg }]}>
                <Text style={[styles.avatarText, { color: colors.text }]}>
                  {m.initial}
                </Text>
              </View>

              <View style={styles.memberInfo}>
                <Text style={styles.memberName}>
                  {`${m.name}${isMe(m) && !m.name.toLowerCase().startsWith('you') ? ' (you)' : ''}`}
                </Text>
                <Text style={styles.memberSub}>{subtitleText}</Text>
              </View>

              {/* Radio Button */}
              <View
                style={[
                  styles.radioCircle,
                  isSelected && styles.radioCircleSelected,
                ]}
              >
                {isSelected && <View style={styles.radioInnerDot} />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Let Member Know Toggle Row */}
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>
          {`Let ${selectedMember.name} know`}
        </Text>
        <Switch
          value={notifyAssignee}
          onValueChange={setNotifyAssignee}
          trackColor={{ false: Colors.borderBold, true: Colors.primary }}
          thumbColor={Colors.white}
          ios_backgroundColor={Colors.borderBold}
        />
      </View>
    </AppBottomSheet>
  );
};

export default ReassignModal;

const styles = StyleSheet.create({
  membersCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    overflow: 'hidden',
    marginBottom: Spacing.xl,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.lg,
  },
  memberRowSelected: {
    backgroundColor: Colors.cardSelected,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderBold,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  avatarText: {
    fontSize: Typography.size.bodyMedium,
    fontFamily: Fonts.bold,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: Typography.size.bodyMedium,
    fontFamily: Fonts.semiBold,
    color: Colors.textLightMutedAlt,
  },
  memberSub: {
    fontSize: Typography.size.bodySmall,
    color: Colors.textSecondaryMuted,
    marginTop: Spacing.xxs,
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.borderMutedAlt,
    justifyContent: 'center',
    alignItems: 'center',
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xl,
    paddingHorizontal: Spacing.xs,
  },
  switchLabel: {
    fontSize: Typography.size.bodyMedium,
    fontFamily: Fonts.semiBold,
    color: Colors.textLightMutedAlt,
  },
});
