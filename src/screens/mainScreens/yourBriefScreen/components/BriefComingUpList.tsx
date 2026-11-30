import React, { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import Colors from '../../../../units/Colors';
import { BriefComingUpItem } from '../types';

export interface BriefComingUpListProps {
  sectionTitle?: string;
  items: BriefComingUpItem[];
  onItemPress?: (item: BriefComingUpItem) => void;
}

const BriefComingUpList: React.FC<BriefComingUpListProps> = ({
  sectionTitle = 'Coming up',   
  items,
  onItemPress,
}) => {
  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>{sectionTitle}</Text>

      <View style={styles.card}>
        {items.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Nothing coming up.</Text>
          </View>
        ) : (
          items.map((item, index) => {
          const isNotFirst = index > 0;
          const isWarning = !!item.isWarning;

          return (
            <TouchableOpacity
              key={item.id}
              style={[styles.itemRow, isNotFirst && styles.itemRowBorder]}
              onPress={() => onItemPress?.(item)}
              activeOpacity={0.7}
            >
              {/* Icon Container */}
              <View
                style={[
                  styles.iconCircle,
                  item.iconBorderColor ? { borderColor: item.iconBorderColor } : null,
                ]}
              >
                <Feather
                  name={(item.iconName as any) || 'calendar'}
                  size={20}
                  color={item.iconColor || '#C9D1DC'}
                />
              </View>

              {/* Details */}
              <View style={styles.contentColumn}>
                <Text style={styles.itemTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text
                  style={[
                    styles.itemSubtitle,
                    isWarning && styles.warningSubtitle,
                  ]}
                  numberOfLines={1}
                >
                  {item.subtitle}
                </Text>
              </View>

              {/* Right Chevron */}
              <Feather name="chevron-right" size={18} color="#5A6880" />
            </TouchableOpacity>
          );
        })
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24,
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 19,
    lineHeight: 24,
    fontFamily: 'Roboto-Bold',
    color: '#B6B8B8',
    marginBottom: 12,
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 69,
    gap: 14,
  },
  itemRowBorder: {
    borderTopWidth: 1,
    borderColor: '#1F3352',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#3A4556',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentColumn: {
    flex: 1,
    gap: 3,
  },
  itemTitle: {
    fontSize: 15.5,
    lineHeight: 20,
    fontFamily: 'Roboto-Medium',
    color: '#B6B8B8',
  },
  itemSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Roboto-Regular',
    color: '#8A97AB',
  },
  warningSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.primary, // #F0913A
    fontFamily: 'Roboto-Medium',
  },
  emptyContainer: {
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Roboto-Regular',
    color: '#8A97AB',
  },
});

export default memo(BriefComingUpList);

