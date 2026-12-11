import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Modal,
  ScrollView,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { useAppSelector } from '../../../../redux';
import { UpdateListPayload } from '../../../../services/listsServices';
import { isUUID } from '../taskApiHelpers';
import { ListGroup } from '../types';

import { Colors, Fonts, Typography } from '../../../../units';
import { useLocalAppAlert } from '../../../../components/AppAlert';

export interface ListOptionsModalProps {
  visible: boolean;
  list: ListGroup | null;
  onClose: () => void;
  onRenameList: (listId: string, newTitle: string) => void;
  onUpdateList?: (
    listId: string,
    payload: UpdateListPayload,
    sharedWithNames?: string[]
  ) => void;
  onDuplicateList: (list: ListGroup) => void;
  onClearDoneItems: (listId: string) => void;
  onArchiveList: (listId: string, archived?: boolean) => void;
  onDeleteList: (listId: string) => void;
}

const EMPTY_MEMBERS: any[] = [];

interface MemberOption {
  id: string;
  name: string;
  isOwner?: boolean;
}

const ListOptionsModal: React.FC<ListOptionsModalProps> = ({
  visible,
  list,
  onClose,
  onRenameList,
  onUpdateList,
  onDuplicateList,
  onClearDoneItems,
  onArchiveList,
  onDeleteList,
}) => {
  const insets = useSafeAreaInsets();
  // In-modal alerts: the app's root alert host draws behind a react-native <Modal>.
  const { alert: showAlert, alertHost } = useLocalAppAlert();
  const familyMembers = useAppSelector(
    (state) =>
      ((state.family.myFamilyData?.family as any)?.members as any[]) ||
      ((state.family.myFamilyData as any)?.members as any[]) ||
      ((state.family.basicFamilyData?.family as any)?.members as any[]) ||
      ((state.family.basicFamilyData as any)?.members as any[]) ||
      ((state.family.family as any)?.members as any[]) ||
      EMPTY_MEMBERS
  );
  const myMemberId = useAppSelector(
    (state) =>
      state.family.myFamilyData?.family?.myMemberId ||
      (state.family.myFamilyData as any)?.myMemberId ||
      state.family.basicFamilyData?.family?.myMemberId ||
      (state.family.basicFamilyData as any)?.myMemberId ||
      state.family.family?.myMemberId ||
      ''
  );

  const members: MemberOption[] = useMemo(() => {
    if (!familyMembers || familyMembers.length === 0) return [];
    return familyMembers.map((m: any) => {
      const id = m.memberId || m.id || m._id;
      return {
        id,
        name: m.fullName || m.name || 'Member',
        isOwner: Boolean(m.isYou || (myMemberId && id === myMemberId)),
      };
    });
  }, [familyMembers, myMemberId]);

  const [titleInput, setTitleInput] = useState<string>('');
  const [shareAllInput, setShareAllInput] = useState<boolean>(true);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  useEffect(() => {
    if (list) {
      setTitleInput(list.title);
      setShareAllInput(Boolean(list.isSharedWithAll));
      const initialIds = members
        .filter(
          (m) =>
            m.isOwner ||
            list.isSharedWithAll ||
            list.sharedWith.some((name) =>
              name.toLowerCase().includes(m.name.toLowerCase().split(' ')[0])
            )
        )
        .map((m) => m.id);
      setSelectedMemberIds(initialIds);
    }
  }, [list, visible, members]);

  if (!list) return null;

  const doneCount = list.items.filter((i) => i.isCompleted).length;

  const handleToggleMember = (memberId: string) => {
    setSelectedMemberIds((prev) => {
      const next = prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId];
      if (
        members.length > 0 &&
        members.every((m) => m.isOwner || next.includes(m.id))
      ) {
        setShareAllInput(true);
      }
      return next;
    });
  };

  const handleSaveChanges = () => {
    const trimmed = titleInput.trim();
    const nameChanged = Boolean(trimmed && trimmed !== list.title);
    const shareAllChanged = shareAllInput !== Boolean(list.isSharedWithAll);

    if (onUpdateList) {
      const payload: UpdateListPayload = {};
      if (nameChanged) payload.name = trimmed;
      if (shareAllChanged || !shareAllInput) {
        if (shareAllInput) {
          if (shareAllChanged) payload.sharedWithAll = true;
        } else {
          payload.sharedWithAll = false;
          payload.memberIds = selectedMemberIds.filter((id) => isUUID(id));
        }
      }

      if (Object.keys(payload).length > 0) {
        const sharedNames = shareAllInput
          ? members.map((m) => m.name)
          : members
              .filter((m) => m.isOwner || selectedMemberIds.includes(m.id))
              .map((m) => m.name);
        onUpdateList(list.id, payload, sharedNames);
      }
    } else if (nameChanged) {
      onRenameList(list.id, trimmed);
    }

    onClose();
  };

  const handleDuplicate = () => {
    onDuplicateList(list);
    onClose();
  };

  const handleClearDone = () => {
    if (doneCount === 0) {
      showAlert('No items to clear', 'There are no completed items on this list.');
      return;
    }
    showAlert(
      'Clear done items?',
      `Are you sure you want to remove ${doneCount} completed items?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            onClearDoneItems(list.id);
            onClose();
          },
        },
      ]
    );
  };

  const handleArchive = () => {
    const nextArchived = !list.isArchived;
    showAlert(
      nextArchived ? 'Archive list?' : 'Unarchive list?',
      nextArchived
        ? `"${list.title}" will be moved to archived lists.`
        : `"${list.title}" will be moved back to active lists.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: nextArchived ? 'Archive' : 'Unarchive',
          onPress: () => {
            onArchiveList(list.id, nextArchived);
            onClose();
          },
        },
      ]
    );
  };

  const handleDelete = () => {
    showAlert(
      'Delete list?',
      `"${list.title}" will be permanently deleted for all family members.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            onDeleteList(list.id);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close list options"
        />

        <View
          style={[
            styles.sheetContainer,
            { paddingBottom: Math.max(insets.bottom, 16) + 16 },
          ]}
        >
          {/* Handle */}
          <View style={styles.handle} />

          {/* Title */}
          <Text style={styles.sheetTitle}>List options</Text>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* List Name Input */}
            <Text style={styles.inputLabel}>List name</Text>
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.textInput}
                value={titleInput}
                onChangeText={setTitleInput}
                placeholder="List name..."
                placeholderTextColor={Colors.textSecondaryMuted}
                selectionColor={Colors.primary}
              />
            </View>

            {/* Share Settings */}
            <View style={styles.toggleCard}>
              <View style={styles.toggleRow}>
                <View style={styles.actionTextCol}>
                  <Text style={styles.toggleTitle}>Share with everyone</Text>
                  <Text style={styles.actionSub}>
                    {shareAllInput
                      ? 'All family members can see this list'
                      : 'Only selected members below'}
                  </Text>
                </View>
                <Switch
                  value={shareAllInput}
                  onValueChange={setShareAllInput}
                  trackColor={{ false: Colors.borderMutedAlt, true: Colors.primary }}
                  thumbColor={Colors.white}
                  accessibilityLabel="Share with everyone"
                />
              </View>

              {!shareAllInput && members.length > 0 && (
                <View style={styles.memberChipsWrap}>
                  {members.map((m) => {
                    const isSelected = Boolean(m.isOwner) || selectedMemberIds.includes(m.id);
                    return (
                      <TouchableOpacity
                        key={m.id}
                        style={[
                          styles.memberChip,
                          isSelected && styles.memberChipSelected,
                        ]}
                        onPress={() => {
                          if (!m.isOwner) handleToggleMember(m.id);
                        }}
                        activeOpacity={m.isOwner ? 1 : 0.7}
                      >
                        <Text
                          style={[
                            styles.memberChipText,
                            isSelected && styles.memberChipTextSelected,
                          ]}
                        >
                          {m.isOwner ? `${m.name} (Owner)` : m.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Actions Card */}
            <View style={styles.actionsCard}>
              {/* Duplicate List */}
              <TouchableOpacity
                style={styles.actionRow}
                onPress={handleDuplicate}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Duplicate list"
              >
                <View style={styles.actionIconBox}>
                  <Feather name="copy" size={20} color={Colors.primary} />
                </View>
                <View style={styles.actionTextCol}>
                  <Text style={styles.actionTitle}>Duplicate list</Text>
                  <Text style={styles.actionSub}>Reuse it for next year</Text>
                </View>
              </TouchableOpacity>

              {/* Clear Done Items */}
              <TouchableOpacity
                style={[styles.actionRow, styles.rowDivider]}
                onPress={handleClearDone}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Clear done items, removes ${doneCount} items`}
              >
                <View style={styles.actionIconBox}>
                  <Feather name="check-circle" size={20} color={Colors.primary} />
                </View>
                <View style={styles.actionTextCol}>
                  <Text style={styles.actionTitle}>Clear done items</Text>
                  <Text style={styles.actionSub}>
                    {doneCount > 0
                      ? `Removes the ${doneCount} ticked items`
                      : 'No ticked items yet'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Archive / Unarchive List */}
              <TouchableOpacity
                style={[styles.actionRow, styles.rowDivider]}
                onPress={handleArchive}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={list.isArchived ? 'Unarchive list' : 'Archive list'}
              >
                <View style={styles.actionIconBox}>
                  <Feather
                    name={list.isArchived ? 'rotate-ccw' : 'archive'}
                    size={20}
                    color={Colors.primary}
                  />
                </View>
                <View style={styles.actionTextCol}>
                  <Text style={styles.actionTitle}>
                    {list.isArchived ? 'Unarchive list' : 'Archive list'}
                  </Text>
                  <Text style={styles.actionSub}>
                    {list.isArchived
                      ? 'Move back to active lists'
                      : 'Hide it, keep the history'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Delete List */}
              <TouchableOpacity
                style={[styles.actionRow, styles.rowDivider]}
                onPress={handleDelete}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Delete list"
              >
                <View style={styles.actionIconBox}>
                  <Feather name="trash-2" size={20} color={Colors.dangerCoral} />
                </View>
                <View style={styles.actionTextCol}>
                  <Text style={[styles.actionTitle, styles.destructiveText]}>
                    Delete list
                  </Text>
                  <Text style={styles.actionSub}>Removes it for everyone</Text>
                </View>
              </TouchableOpacity>
            </View>
          </ScrollView>

          {/* Save Changes Button */}
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleSaveChanges}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Save changes"
          >
            <Text style={styles.saveBtnText}>Save changes</Text>
          </TouchableOpacity>
        </View>
        {alertHost}
      </View>
    </Modal>
  );
};

export default ListOptionsModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: Colors.tasksDarkOverlay,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetContainer: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: Colors.borderBold,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: '90%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderMutedAlt,
    alignSelf: 'center',
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: Typography.size.title,
    fontFamily: Fonts.bold,
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 20,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  inputLabel: {
    fontSize: Typography.size.bodySmall,
    fontFamily: Fonts.semiBold,
    color: Colors.textLightMutedAlt,
    marginBottom: 8,
  },
  inputContainer: {
    backgroundColor: Colors.transparent,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    paddingHorizontal: 16,
    height: 50,
    justifyContent: 'center',
    marginBottom: 20,
  },
  textInput: {
    fontSize: Typography.size.bodyMedium,
    fontFamily: Fonts.semiBold,
    color: Colors.white,
  },
  toggleCard: {
    backgroundColor: Colors.transparent,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    overflow: 'hidden',
    marginBottom: 16,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  toggleTitle: {
    fontSize: Typography.size.bodyMedium,
    fontFamily: Fonts.bold,
    color: Colors.white,
    marginBottom: 2,
  },
  memberChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  memberChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderMutedAlt,
    backgroundColor: Colors.transparent,
  },
  memberChipSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.tasksOrangeTint,
  },
  memberChipText: {
    fontSize: Typography.size.caption,
    fontFamily: Fonts.semiBold,
    color: Colors.textSecondaryMuted,
  },
  memberChipTextSelected: {
    color: Colors.primary,
  },
  actionsCard: {
    backgroundColor: Colors.transparent,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    overflow: 'hidden',
    marginBottom: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderBold,
  },
  actionIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  actionTextCol: {
    flex: 1,
  },
  actionTitle: {
    fontSize: Typography.size.subtitle,
    fontFamily: Fonts.bold,
    color: Colors.white,
    marginBottom: 2,
  },
  actionSub: {
    fontSize: Typography.size.bodySmall,
    color: Colors.textSecondaryMuted,
  },
  destructiveText: {
    color: Colors.dangerCoral,
  },
  saveBtn: {
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  saveBtnText: {
    fontSize: Typography.size.subtitle,
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
});

