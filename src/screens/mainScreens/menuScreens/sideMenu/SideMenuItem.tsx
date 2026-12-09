import React, { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { sideMenuStyles as styles } from './sideMenu.styles';
import type { SideMenuAction, SideMenuItemConfig } from './sideMenuItems';

interface SideMenuItemProps extends SideMenuItemConfig {
  onPress: (action: SideMenuAction) => void;
}

const SideMenuItem: React.FC<SideMenuItemProps> = ({ action, icon, title, badge, onPress }) => (
  <TouchableOpacity
    style={styles.menuRow}
    onPress={() => onPress(action)}
    activeOpacity={0.7}
    accessibilityRole="button"
    accessibilityLabel={title}
  >
    <View style={styles.menuIconBox}>
      <Feather name={icon as any} size={20} color="#FFFFFF" />
    </View>
    <Text style={styles.menuTitle}>{title}</Text>
    {badge ? <Text style={styles.menuBadgeText}>{badge}</Text> : null}
    <Feather name="chevron-right" size={18} color="#5D6C83" />
  </TouchableOpacity>
);

export default memo(SideMenuItem);
