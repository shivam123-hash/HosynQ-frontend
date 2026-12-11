import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FamilyMemberOption, ListType } from '../types';
import CommonBtn from '../../../../components/CommonBtn';
import { Colors, Fonts, Typography } from '../../../../units';

export interface ListFilterState {
  type: 'all' | ListType;
  status: 'all' | 'active' | 'archived';
  sharedWith: 'everyone' | 'all_family' | string;
}

export interface FilterListsModalProps {
  visible: boolean;
  onClose: () => void;
  filters: ListFilterState;
  onApplyFilters: (filters: ListFilterState) => void;
  matchCount: number;
  members?: FamilyMemberOption[];
}

const LIST_TYPES: { id: ListFilterState['type']; label: string }[] = [
  { id: 'all', label: 'All types' },
  { id: 'grocery', label: 'Grocery' },
  { id: 'packing', label: 'Packing' },
  { id: 'school', label: 'School' },
  { id: 'party', label: 'Party' },
  { id: 'custom', label: 'Custom' },
];

const STATUS_OPTIONS: { id: ListFilterState['status']; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'archived', label: 'Archived' },
];

const FilterListsModal: React.FC<FilterListsModalProps> = ({
  visible,
  onClose,
  filters,
  onApplyFilters,
  matchCount,
  members = [],
}) => {
  const insets = useSafeAreaInsets();
  const [localFilters, setLocalFilters] = React.useState<ListFilterState>(filters);

  React.useEffect(() => {
    setLocalFilters(filters);
  }, [filters, visible]);

  const handleClearAll = () => {
    setLocalFilters({
      type: 'all',
      status: 'all',
      sharedWith: 'everyone',
    });
  };

  const handleSave = () => {
    onApplyFilters(localFilters);
    onClose();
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
        />

        <View
          style={[
            styles.sheetContainer,
            { paddingBottom: Math.max(insets.bottom, 16) + 14 },
          ]}
        >
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>Filter lists</Text>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* List Type */}
            <Text style={styles.sectionHeader}>LIST TYPE</Text>
            <View style={styles.chipsWrap}>
              {LIST_TYPES.map((opt) => {
                const isSelected = localFilters.type === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.chip, isSelected && styles.chipSelected]}
                    onPress={() =>
                      setLocalFilters((prev) => ({ ...prev, type: opt.id }))
                    }
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        isSelected && styles.chipTextSelected,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Status */}
            <Text style={styles.sectionHeader}>STATUS</Text>
            <View style={styles.chipsWrap}>
              {STATUS_OPTIONS.map((opt) => {
                const isSelected = localFilters.status === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.chip, isSelected && styles.chipSelected]}
                    onPress={() =>
                      setLocalFilters((prev) => ({ ...prev, status: opt.id }))
                    }
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        isSelected && styles.chipTextSelected,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Shared With */}
            <Text style={styles.sectionHeader}>SHARED WITH</Text>
            <View style={styles.chipsWrap}>
              <TouchableOpacity
                style={[
                  styles.chip,
                  localFilters.sharedWith === 'everyone' && styles.chipSelected,
                ]}
                onPress={() =>
                  setLocalFilters((prev) => ({ ...prev, sharedWith: 'everyone' }))
                }
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.chipText,
                    localFilters.sharedWith === 'everyone' &&
                      styles.chipTextSelected,
                  ]}
                >
                  Everyone
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.chip,
                  localFilters.sharedWith === 'all_family' && styles.chipSelected,
                ]}
                onPress={() =>
                  setLocalFilters((prev) => ({
                    ...prev,
                    sharedWith: 'all_family',
                  }))
                }
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.chipText,
                    localFilters.sharedWith === 'all_family' &&
                      styles.chipTextSelected,
                  ]}
                >
                  All family
                </Text>
              </TouchableOpacity>

              {members.map((m) => {
                const isSelected =
                  localFilters.sharedWith === m.name ||
                  localFilters.sharedWith === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.chip, isSelected && styles.chipSelected]}
                    onPress={() =>
                      setLocalFilters((prev) => ({ ...prev, sharedWith: m.name }))
                    }
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        isSelected && styles.chipTextSelected,
                      ]}
                    >
                      {m.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.bottomButtonsRow}>
            <CommonBtn
              title="Clear all"
              onPress={handleClearAll}
              backgroundColor="transparent"
              borderColor={Colors.borderMutedAlt}
              borderWidth={1.5}
              textColor={Colors.white}
              height={50}
              borderRadius={25}
              containerStyle={{ flex: 1 }}
              fontSize={15}
            />

            <CommonBtn
              title={`Show ${matchCount} lists`}
              onPress={handleSave}
              backgroundColor={Colors.primary}
              textColor={Colors.white}
              height={50}
              borderRadius={25}
              containerStyle={{ flex: 1.3 }}
              fontSize={15}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default FilterListsModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: Colors.modalOverlay,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
  },
  sheetContainer: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1.5,
    borderColor: Colors.borderBold,
    maxHeight: '85%',
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderMutedAlt,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: Typography.size.titleLarge,
    fontFamily: Fonts.bold,
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 20,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  sectionHeader: {
    fontSize: Typography.size.captionSmall,
    fontFamily: Fonts.bold,
    letterSpacing: 1.2,
    color: Colors.textSecondaryMuted,
    marginBottom: 10,
    marginTop: 6,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.borderBold,
    backgroundColor: 'transparent',
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: Typography.size.body,
    fontFamily: Fonts.semiBold,
    color: Colors.textLightMutedAlt,
  },
  chipTextSelected: {
    color: Colors.background,
    fontFamily: Fonts.bold,
  },
  bottomButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 8,
  },
});
