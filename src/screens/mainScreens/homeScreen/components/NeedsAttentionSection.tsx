import React, { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { Colors, Fonts } from '../../../../units';
import { AttentionItem } from '../types';
import { NeedsAttentionSectionSkeleton } from '../../../../components/SkeletonLoader';

export interface NeedsAttentionSectionProps {
  items: AttentionItem[];
  loading?: boolean;
  onViewAll?: () => void;
  onItemPress?: (item: AttentionItem) => void;
}

const NeedsAttentionSection: React.FC<NeedsAttentionSectionProps> = ({
  items,
  loading = false,
  onViewAll,
  onItemPress,
}) => {
  if (loading && (!items || items.length === 0)) {
    return <NeedsAttentionSectionSkeleton />;
  }

  if (!items || items.length === 0) return null;

  const renderIcon = (item: AttentionItem) => {
    const src = String(item.source || '').toUpperCase();
    if (src === 'REMINDER') {
      return (
        <Feather
          name="bell"
          size={18}
          color={item.isOverdue ? '#F07A5A' : '#F6C08E'}
        />
      );
    }
    if (src === 'IMPORTANT_DATE') {
      return <Feather name="gift" size={18} color="#F6C08E" />;
    }
    if (src === 'VAULT') {
      const grp = String(item.group || '').toUpperCase();
      const iconName =
        grp === 'ASSET' || grp === 'VEHICLE' || grp === 'CAR' || grp === 'MOTOR'
          ? 'truck'
          : grp === 'INSURANCE'
          ? 'shield'
          : 'file-text';
      return (
        <Feather
          name={iconName}
          size={18}
          color={item.isOverdue ? '#F07A5A' : '#C9D1DC'}
        />
      );
    }
    if (src === 'LIFE_PROFILE') {
      return (
        <Feather
          name="file-text"
          size={18}
          color={item.isOverdue ? '#F07A5A' : '#C9D1DC'}
        />
      );
    }
    switch (item.type) {
      case 'urgent':
        return <Feather name="alert-circle" size={18} color="#F07A5A" />;
      case 'warning':
        return <Feather name="clock" size={18} color="#C9D1DC" />;
      case 'info':
      default:
        return <Feather name="file-text" size={18} color="#C9D1DC" />;
    }
  };

  return (
    <View style={styles.section}>
      {/* Section Header */}
      <View style={styles.headerRow}>
        <Text style={styles.title}>Needs attention</Text>
        <TouchableOpacity
          onPress={onViewAll}
          activeOpacity={0.7}
          style={styles.viewAllBtn}
        >
          <Text style={styles.viewAllText}>View all</Text>
        </TouchableOpacity>
      </View>

      {/* Attention List Card */}
      <View style={styles.card}>
        {items.map((item, index) => {
          const isFirst = index === 0;
          const isUrgent = item.type === 'urgent';
          const itemKey = item.id ? String(item.id) : `attn-item-${index}`;
          return (
            <TouchableOpacity
              key={itemKey}
              onPress={() => onItemPress?.(item)}
              activeOpacity={0.7}
              style={[styles.itemRow, !isFirst && styles.rowBorder]}
            >
              {/* Type Icon Circle */}
              <View
                style={[
                  styles.iconCircle,
                  isUrgent
                    ? styles.urgentIconCircle
                    : String(item.source || '').toUpperCase() === 'REMINDER' ||
                      String(item.source || '').toUpperCase() === 'IMPORTANT_DATE'
                    ? styles.reminderIconCircle
                    : styles.normalIconCircle,
                ]}
              >
                {renderIcon(item)}
              </View>

              {/* Text Info */}
              <View style={styles.contentCol}>
                <Text style={styles.itemTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text
                  style={[
                    styles.itemSubtitle,
                    item.isOverdue ? styles.overdueSubtitle : styles.normalSubtitle,
                  ]}
                  numberOfLines={1}
                >
                  {item.subtitle}
                </Text>
              </View>

              {/* Chevron */}
              <Feather name="chevron-right" size={16} color="#5A6880" />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

export default memo(NeedsAttentionSection);

const styles = StyleSheet.create({
  section: {
    marginHorizontal: 16,
    marginBottom: 30,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 34,
  },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontFamily: Fonts.bold,
    color: '#CAD4DF',
  },
  viewAllBtn: {
    height: 32,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: 'rgba(240, 144, 52, 0.16)',
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewAllText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Fonts.medium,
    color: Colors.primary,
  },
  card: {
    backgroundColor: Colors.cardBackground || '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.borderBold || '#1F3352',
    overflow: 'hidden',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 14,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderBold || '#1F3352',
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  urgentIconCircle: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#6B3A2A',
  },
  reminderIconCircle: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#6E4924',
  },
  normalIconCircle: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#3A4556',
  },
  contentCol: {
    flex: 1,
    gap: 3,
  },
  itemTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: Fonts.medium,
    color: '#CAD4DF',
  },
  itemSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Fonts.regular,
  },
  overdueSubtitle: {
    color: '#F07A5A',
  },
  normalSubtitle: {
    color: '#8A97AB',
  },
});
