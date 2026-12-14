import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  ScrollView,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import Colors from '../../../units/Colors';
import CircleThreeDotsLoader from '../../../components/CircleThreeDotsLoader';
import chatServices from '../../../services/chatServices';
import pulseServices from '../../../services/pulseServices';
import { Fonts } from '../../../units';
import { useAppSelector } from '../../../redux';
import { SelectableShareItem, SharedItemData } from './types';

export interface ShareItemModalProps {
  visible: boolean;
  onClose: () => void;
  onShareItem: (item: SelectableShareItem | SharedItemData) => void;
}

type TabType = 'tasks' | 'events' | 'lists' | 'polls';

const TABS: Array<{ key: TabType; label: string; icon: string; noun: string }> = [
  { key: 'tasks', label: 'Tasks', icon: 'check-square', noun: 'task' },
  { key: 'events', label: 'Events', icon: 'calendar', noun: 'event' },
  { key: 'lists', label: 'Lists', icon: 'list', noun: 'list' },
  { key: 'polls', label: 'Polls', icon: 'bar-chart-2', noun: 'poll' },
];

/**
 * The list area keeps one fixed height whether it shows the loader, an empty
 * state or items, so the sheet never grows/shrinks (no flicker on Android).
 */
const LIST_HEIGHT = Math.round(
  Math.min(340, Math.max(240, Dimensions.get('window').height * 0.4))
);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2026-12-14" or "2026-12-14T00:00:00.000Z" → "Mon, Dec 14" (the calendar day, no timezone shift). */
export const formatShareDate = (value?: string | null): string => {
  if (!value) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!m) return String(value);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return String(value);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}${
    sameYear ? '' : `, ${d.getFullYear()}`
  }`;
};

const mapTaskToShareItem = (t: any): SelectableShareItem => {
  const assigneesStr =
    t.assignees && t.assignees.length > 0
      ? t.assignees.map((a: any) => a.fullName || a.member?.fullName || 'Member').join(', ')
      : 'Unassigned';
  const dueStr = t.dueOn ? `Due ${formatShareDate(t.dueOn)}` : 'No due date';
  return {
    id: t.id,
    type: 'task',
    title: t.title || 'Untitled task',
    subtitle: `Assigned to ${assigneesStr} · ${dueStr}`,
    iconName: 'check-square',
    iconColor: t.overdue ? Colors.dangerRed : Colors.primary,
    iconBgColor: 'transparent',
  };
};

const mapEventToShareItem = (e: any): SelectableShareItem => {
  const timeStr = e.startTime || (e.allDay ? 'All day' : '');
  const locStr = e.location ? ` · ${e.location}` : '';
  const dateStr = formatShareDate(e.startsOn || e.occurrenceOn) || 'Upcoming';
  const subtitle = `${dateStr}${timeStr ? ` · ${timeStr}` : ''}${locStr}`;
  return {
    id: e.id,
    type: 'event',
    title: e.title || 'Untitled event',
    subtitle,
    iconName: e.category === 'BIRTHDAY' ? 'gift' : 'calendar',
    iconColor: e.category === 'BIRTHDAY' ? '#F0913A' : '#3A8EF0',
    iconBgColor: 'transparent',
  };
};

const mapListToShareItem = (l: any): SelectableShareItem => {
  const done = l.counts?.done ?? l.doneCount ?? (l.items?.filter((i: any) => i.done || i.doneAt)?.length || 0);
  const total = l.counts?.total ?? l.totalCount ?? (l.items?.length || 0);
  const sharedBy = l.createdBy?.fullName ? ` · Shared by ${l.createdBy.fullName}` : '';
  return {
    id: l.id,
    type: 'list',
    title: l.name || l.title || 'Family List',
    subtitle: total > 0 ? `${done} of ${total} done${sharedBy}` : `Empty list${sharedBy}`,
    iconName: 'list',
    iconColor: Colors.accentTeal,
    iconBgColor: 'transparent',
  };
};

const mapPollToShareItem = (p: any): SelectableShareItem => {
  const closed = String(p.status || '').toUpperCase() === 'CLOSED';
  const voted = `${p.voterCount || 0} of ${p.eligibleCount || 0} voted`;
  return {
    id: p.id,
    type: 'poll',
    title: p.question || 'Family poll',
    subtitle: `${closed ? 'Closed' : 'Active'} · ${voted}`,
    iconName: 'bar-chart-2',
    iconColor: closed ? '#8A97AB' : Colors.primary,
    iconBgColor: 'transparent',
  };
};

const EMPTY_TABS: Record<TabType, SelectableShareItem[]> = {
  tasks: [],
  events: [],
  lists: [],
  polls: [],
};

export const ShareItemModal: React.FC<ShareItemModalProps> = ({
  visible,
  onClose,
  onShareItem,
}) => {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<TabType>('tasks');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [loading, setLoading] = useState(false);

  // Cached items from Redux for immediate responsive display
  const reduxTasks = useAppSelector((state) => state.tasks?.tasks || []);
  const reduxEvents = useAppSelector((state) => state.calendar?.feed?.events || []);
  const reduxLists = useAppSelector((state) => state.lists?.lists || []);
  const reduxPolls = useAppSelector((state) => state.pulse?.activePolls || []);

  // Read through refs so loading runs once per open, not on every tab/store change.
  const cacheRef = useRef({ reduxTasks, reduxEvents, reduxLists, reduxPolls });
  cacheRef.current = { reduxTasks, reduxEvents, reduxLists, reduxPolls };
  const activeTabRef = useRef<TabType>(activeTab);
  activeTabRef.current = activeTab;

  const [itemsByTab, setItemsByTab] = useState<Record<TabType, SelectableShareItem[]>>(EMPTY_TABS);

  const fromCache = (): Record<TabType, SelectableShareItem[]> => {
    const c = cacheRef.current;
    return {
      tasks: c.reduxTasks.map(mapTaskToShareItem),
      events: c.reduxEvents.map(mapEventToShareItem),
      lists: c.reduxLists.map(mapListToShareItem),
      polls: c.reduxPolls.map(mapPollToShareItem),
    };
  };

  // Fetch real shareable items from Backend (once each time the sheet opens)
  const loadShareableItems = useCallback(async () => {
    setLoading(true);
    const cached = fromCache();
    try {
      const [tasksRes, eventsRes, listsRes, activePollsRes, closedPollsRes] =
        await Promise.allSettled([
          chatServices.getTasksForShare(),
          chatServices.getEventsForShare(),
          chatServices.getListsForShare(),
          pulseServices.listPolls({ status: 'ACTIVE', limit: 30 }),
          pulseServices.listPolls({ status: 'CLOSED', limit: 20 }),
        ]);

      const pick = <T,>(res: PromiseSettledResult<any>, key: string, map: (x: any) => T, fallback: T[]) =>
        res.status === 'fulfilled' && Array.isArray(res.value?.[key])
          ? res.value[key].map(map)
          : fallback;

      const polls = [
        ...(activePollsRes.status === 'fulfilled' ? activePollsRes.value?.polls || [] : []),
        ...(closedPollsRes.status === 'fulfilled' ? closedPollsRes.value?.polls || [] : []),
      ].map(mapPollToShareItem);

      const next: Record<TabType, SelectableShareItem[]> = {
        tasks: pick(tasksRes, 'tasks', mapTaskToShareItem, cached.tasks),
        events: pick(eventsRes, 'events', mapEventToShareItem, cached.events),
        lists: pick(listsRes, 'lists', mapListToShareItem, cached.lists),
        polls:
          activePollsRes.status === 'fulfilled' || closedPollsRes.status === 'fulfilled'
            ? polls
            : cached.polls,
      };
      setItemsByTab(next);

      // Keep the selection if it still exists, else pick the first item of the open tab.
      const tabItems = next[activeTabRef.current];
      setSelectedItemId((prev) =>
        tabItems.some((item) => item.id === prev) ? prev : tabItems[0]?.id || ''
      );
    } catch {
      setItemsByTab(cached);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      // Seed with cached items immediately, then refresh from the server.
      const cached = fromCache();
      setItemsByTab(cached);
      setSelectedItemId(cached[activeTabRef.current][0]?.id || '');
      loadShareableItems();
    } else {
      setSearchQuery('');
      setSelectedItemId('');
    }
  }, [visible, loadShareableItems]);

  // Tab switch handler
  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab);
    setSearchQuery('');
    setSelectedItemId(itemsByTab[tab]?.[0]?.id || '');
  };

  const currentTabItems = useMemo(() => itemsByTab[activeTab] || [], [itemsByTab, activeTab]);
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return currentTabItems;
    const query = searchQuery.toLowerCase();
    return currentTabItems.filter(
      (item) =>
        item.title.toLowerCase().includes(query) ||
        item.subtitle.toLowerCase().includes(query)
    );
  }, [currentTabItems, searchQuery]);

  const selectedItem = useMemo(() => {
    return currentTabItems.find((item) => item.id === selectedItemId);
  }, [currentTabItems, selectedItemId]);

  const handleShare = () => {
    if (!selectedItem) return;
    onShareItem(selectedItem);
    onClose();
  };

  const getButtonText = () => {
    const singleNoun = TABS.find((t) => t.key === activeTab)?.noun || 'item';
    return selectedItem ? `Share 1 ${singleNoun}` : `Select a ${singleNoun}`;
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        {/* Backdrop touchable to close */}
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />

        <View
          style={[
            styles.sheetContainer,
            { paddingBottom: Math.max(insets.bottom, 20) },
          ]}
        >
          {/* Drag Handle */}
          <View style={styles.handleBar} />

          {/* Title */}
          <Text style={styles.sheetTitle}>Share in Family chat</Text>

          {/* Segmented Control Tabs */}
          <View style={styles.tabBar}>
            {TABS.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.tabButton, active && styles.tabButtonActive]}
                  onPress={() => handleTabChange(tab.key)}
                  activeOpacity={0.7}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Feather
                    name={tab.icon as any}
                    size={14}
                    color={active ? '#171612' : '#C8D1DC'}
                    style={styles.tabIcon}
                  />
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Search Bar */}
          <View style={styles.searchBar}>
            <Feather
              name="search"
              size={18}
              color="#8A97AB"
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={`Search ${activeTab}`}
              placeholderTextColor="#8A97AB"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Feather name="x" size={16} color="#8A97AB" />
              </TouchableOpacity>
            )}
          </View>

          {/* Items Card List */}
          <ScrollView
            style={styles.listScrollView}
            contentContainerStyle={[
              styles.listContainer,
              filteredItems.length === 0 && styles.listContainerCentered,
            ]}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled={true}
            keyboardShouldPersistTaps="handled"
          >
            {loading && currentTabItems.length === 0 ? (
              <View style={styles.loadingBox}>
                <CircleThreeDotsLoader size={26} dotSize={5} color={Colors.primary} />
                <Text style={styles.loadingText}>Loading {activeTab}...</Text>
              </View>
            ) : filteredItems.length === 0 ? (
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconCircle}>
                  <Feather
                    name={(TABS.find((t) => t.key === activeTab)?.icon || 'list') as any}
                    size={26}
                    color="#63758E"
                  />
                </View>
                <Text style={styles.emptyTitle}>
                  {searchQuery.trim() ? `No matching ${activeTab}` : `No ${activeTab} found`}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {searchQuery.trim()
                    ? 'Try searching with a different keyword'
                    : `Your family has no ${activeTab} available to share right now.`}
                </Text>
              </View>
            ) : (
              filteredItems.map((item, index) => {
                const isSelected = selectedItemId === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.itemRow,
                      index > 0 && styles.itemRowDivider,
                    ]}
                    onPress={() => setSelectedItemId(item.id)}
                    activeOpacity={0.7}
                  >
                    {/* Checkbox */}
                    <View
                      style={[
                        styles.checkbox,
                        isSelected && styles.checkboxSelected,
                      ]}
                    >
                      {isSelected && (
                        <Feather name="check" size={14} color="#171612" />
                      )}
                    </View>

                    {/* Icon */}
                    <View
                      style={[
                        styles.itemIconBox,
                        { borderColor: item.iconColor },
                      ]}
                    >
                      <Feather
                        name={item.iconName as any}
                        size={20}
                        color={item.iconColor}
                      />
                    </View>

                    {/* Text details */}
                    <View style={styles.itemTextGroup}>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.itemSubtitle} numberOfLines={2}>
                        {item.subtitle}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {/* Bottom Share Button */}
          <TouchableOpacity
            style={[
              styles.shareCTAButton,
              !selectedItem && styles.shareCTAButtonDisabled,
            ]}
            onPress={handleShare}
            disabled={!selectedItem}
            activeOpacity={0.85}
          >
            <Text style={styles.shareCTAButtonText}>{getButtonText()}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#122440',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#1F3249',
    maxHeight: '88%',
  },
  handleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3A4A62',
    alignSelf: 'center',
    marginBottom: 18,
  },
  sheetTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: Colors.white,
    letterSpacing: -0.3,
    marginBottom: 18,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#0B1728',
    borderRadius: 26,
    padding: 4,
    borderWidth: 1,
    borderColor: '#1F3249',
    marginBottom: 16,
    height: 52,
    alignItems: 'center',
  },
  tabButton: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: {
    backgroundColor: Colors.primary,
  },
  tabIcon: {
    marginRight: 5,
  },
  tabText: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: '#C8D1DC',
  },
  tabTextActive: {
    color: '#171612',
    fontFamily: Fonts.bold,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B1728',
    borderRadius: 25,
    paddingHorizontal: 16,
    height: 50,
    borderWidth: 1,
    borderColor: '#1F3249',
    marginBottom: 16,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    color: Colors.white,
    fontSize: 15,
    padding: 0,
  },
  listScrollView: {
    // Fixed, not max: loader, empty state and items all take the same space.
    height: LIST_HEIGHT,
    flexGrow: 0,
    marginBottom: 20,
    backgroundColor: '#0E1E34',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3249',
  },
  listContainer: {
    flexGrow: 1,
  },
  listContainerCentered: {
    justifyContent: 'center',
  },
  loadingBox: {
    paddingVertical: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#8A97AB',
    fontSize: 13,
    fontFamily: Fonts.medium,
    marginTop: 8,
  },
  emptyBox: {
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    color: Colors.white,
    fontSize: 15,
    fontFamily: Fonts.medium,
    marginBottom: 4,
  },
  emptySubtitle: {
    color: '#8A97AB',
    fontSize: 12,
    fontFamily: Fonts.regular,
    textAlign: 'center',
    lineHeight: 16,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  itemRowDivider: {
    borderTopWidth: 1,
    borderTopColor: '#172740',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#3A4A62',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    backgroundColor: 'transparent',
  },
  checkboxSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  itemIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
  },
  itemTextGroup: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 15,
    fontFamily: Fonts.semiBold,
    color: Colors.white,
    marginBottom: 4,
  },
  itemSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
  shareCTAButton: {
    height: 54,
    backgroundColor: Colors.primary,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareCTAButtonDisabled: {
    backgroundColor: '#3A4A62',
  },
  shareCTAButtonText: {
    color: Colors.white,
    fontSize: 16,
    fontFamily: Fonts.bold,
  },
});

export default ShareItemModal;
