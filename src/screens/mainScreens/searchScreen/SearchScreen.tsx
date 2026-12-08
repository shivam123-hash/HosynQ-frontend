import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import { Colors, Fonts } from '../../../units';
import CircleThreeDotsLoader from '../../../components/CircleThreeDotsLoader';
import AppTopBar from '../../../components/AppTopBar';
import { useAppSelector } from '../../../redux';
import homeServices from '../../../services/homeServices';

export type SearchTabType = 'ALL' | 'TASKS' | 'EVENTS' | 'MEMBERS' | 'DOCUMENTS';

export interface SearchScreenProps {
  onBack?: () => void;
  onProfilePress?: () => void;
  onNotificationsPress?: () => void;
  onCompassPress?: () => void;
  onSelectMember?: (member: any) => void;
  onSelectEvent?: (event: any) => void;
  onSelectTask?: (task: any) => void;
  onSelectDocument?: (document: any) => void;
}

interface SearchMember {
  id: string;
  name: string;
  relationship?: string;
  status?: string;
  avatar?: string;
}

interface SearchEvent {
  id: string;
  title: string;
  dateTime?: string;
  location?: string;
}

interface SearchTask {
  id: string;
  title: string;
  dueDate?: string;
  assignees?: string;
}

interface SearchDocument {
  id: string;
  title: string;
  type?: string;
  scannedDate?: string;
}

interface SearchResultsState {
  members: SearchMember[];
  events: SearchEvent[];
  tasks: SearchTask[];
  documents: SearchDocument[];
  totalCount: number;
}

const INITIAL_RESULTS: SearchResultsState = {
  members: [],
  events: [],
  tasks: [],
  documents: [],
  totalCount: 0,
};

const TAB_OPTIONS: { key: SearchTabType; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'TASKS', label: 'Tasks' },
  { key: 'EVENTS', label: 'Events' },
  { key: 'MEMBERS', label: 'Members' },
  { key: 'DOCUMENTS', label: 'Documents' },
];

const SearchScreen: React.FC<SearchScreenProps> = ({
  onBack,
  onProfilePress,
  onNotificationsPress,
  onCompassPress,
  onSelectMember,
  onSelectEvent,
  onSelectTask,
  onSelectDocument,
}) => {
  const user = useAppSelector((state) => state.auth?.user);
  const unreadCount = useAppSelector((state) => state.notifications?.unreadCount || 0);
  const userInitial = user?.fullName?.[0]?.toUpperCase() || user?.name?.[0]?.toUpperCase() || 'P';

  const [query, setQuery] = useState<string>('');
  const [activeTab, setActiveTab] = useState<SearchTabType>('ALL');
  const [loading, setLoading] = useState<boolean>(false);
  const [results, setResults] = useState<SearchResultsState>(INITIAL_RESULTS);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  const debounceTimerRef = useRef<any>(null);

  const performSearch = useCallback(
    async (searchTerm: string, tab: SearchTabType) => {
      const trimmed = searchTerm.trim();
      if (!trimmed) {
        setResults(INITIAL_RESULTS);
        setHasSearched(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      setHasSearched(true);
      try {
        const response = await homeServices.search({
          q: trimmed,
          type: tab,
          limit: 30,
        });

        const data = response?.data || response;
        const members: SearchMember[] = (data?.members || []).map((m: any) => ({
          id: m.id || m._id || String(Math.random()),
          name: m.name || m.fullName || m.title || 'Member',
          relationship: m.relationship || m.role || 'Family Member',
          status: m.status || m.locationStatus || '',
          avatar: m.avatar || m.avatarUrl,
        }));

        const events: SearchEvent[] = (data?.events || []).map((e: any) => ({
          id: e.id || e._id || String(Math.random()),
          title: e.title || e.name || 'Event',
          dateTime: e.dateTime || e.dateString || e.time || 'Upcoming',
          location: e.location || e.venue || '',
        }));

        const tasks: SearchTask[] = (data?.tasks || []).map((t: any) => ({
          id: t.id || t._id || String(Math.random()),
          title: t.title || t.name || 'Task',
          dueDate: t.dueDate || t.due || 'Soon',
          assignees: t.assignees || t.assignedTo || '',
        }));

        const documents: SearchDocument[] = (data?.documents || []).map((d: any) => ({
          id: d.id || d._id || String(Math.random()),
          title: d.title || d.name || 'Document',
          type: d.type || d.fileType || 'PDF',
          scannedDate: d.scannedDate || d.createdDate || '',
        }));

        const totalCount =
          typeof data?.totalCount === 'number'
            ? data.totalCount
            : members.length + events.length + tasks.length + documents.length;

        setResults({
          members,
          events,
          tasks,
          documents,
          totalCount,
        });
      } catch (err) {
        // Fallback for offline/test environments
        setResults(INITIAL_RESULTS);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      performSearch(query, activeTab);
    }, 300);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query, activeTab, performSearch]);

  const handleClear = () => {
    setQuery('');
    setResults(INITIAL_RESULTS);
    setHasSearched(false);
  };

  const getInitials = (name: string): string => {
    if (!name) return '??';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  // Highlights search query inside text
  const renderHighlightedText = (
    text: string,
    baseStyle: any,
    highlightStyle: any
  ) => {
    if (!query.trim()) {
      return <Text style={baseStyle}>{text}</Text>;
    }
    const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');
    const parts = text.split(regex);

    return (
      <Text style={baseStyle}>
        {parts.map((part, index) =>
          regex.test(part) ? (
            <Text key={index} style={[baseStyle, highlightStyle]}>
              {part}
            </Text>
          ) : (
            part
          )
        )}
      </Text>
    );
  };

  const showMembers =
    (activeTab === 'ALL' || activeTab === 'MEMBERS') && results.members.length > 0;
  const showEvents =
    (activeTab === 'ALL' || activeTab === 'EVENTS') && results.events.length > 0;
  const showTasks =
    (activeTab === 'ALL' || activeTab === 'TASKS') && results.tasks.length > 0;
  const showDocuments =
    (activeTab === 'ALL' || activeTab === 'DOCUMENTS') && results.documents.length > 0;

  const hasAnyResults = showMembers || showEvents || showTasks || showDocuments;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" />

      {/* Main Top Header Bar */}
      <AppTopBar
        userInitial={userInitial}
        avatarUrl={user?.avatar || user?.avatarUrl}
        unreadCount={unreadCount}
        hasUnreadNotifications={unreadCount > 0}
        onAvatarPress={onProfilePress}
        onNotificationsPress={onNotificationsPress}
        onCompassPress={onCompassPress}
        leftComponent={
          <TouchableOpacity
            onPress={onBack}
            style={styles.backButton}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Feather name="chevron-left" size={22} color={Colors.white} />
          </TouchableOpacity>
        }
      />

      {/* Top Search Header */}
      <View style={styles.headerRow}>
        <View style={styles.searchBarContainer}>
          <Feather name="search" size={18} color="#8E9CAE" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search"
            placeholderTextColor="#6B7C93"
            value={query}
            onChangeText={setQuery}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={() => Keyboard.dismiss()}
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={handleClear}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.clearBtn}
            >
              <Feather name="x-circle" size={18} color="#8E9CAE" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filter Tabs / Pills */}
      <View style={styles.tabsContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScrollContent}
        >
          {TAB_OPTIONS.map((tab) => {
            const isActive = activeTab === tab.key;
            const labelText =
              tab.key === 'ALL' && results.totalCount > 0 && hasSearched
                ? `All ${results.totalCount}`
                : tab.label;

            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[styles.tabPill, isActive && styles.tabPillActive]}
                activeOpacity={0.8}
              >
                <Text
                  style={[styles.tabPillText, isActive && styles.tabPillTextActive]}
                >
                  {labelText}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Content Area */}
      {loading ? (
        <View style={styles.centerContainer}>
          <CircleThreeDotsLoader size={44} color="#FF8A00" />
          <Text style={styles.loadingText}>Searching across family hub...</Text>
        </View>
      ) : hasSearched && !hasAnyResults ? (
        <View style={styles.centerContainer}>
          <Feather name="search" size={48} color="#2A3D5D" />
          <Text style={styles.emptyTitle}>No results found</Text>
          <Text style={styles.emptySubtitle}>
            No matches found for &quot;{query}&quot;. Try checking for spelling or searching for another term.
          </Text>
        </View>
      ) : (
        <ScrollView
          style={styles.resultsScroll}
          contentContainerStyle={styles.resultsContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* MEMBERS Section */}
          {showMembers && (
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>MEMBERS</Text>
              {results.members.map((member) => (
                <TouchableOpacity
                  key={`member-${member.id}`}
                  style={styles.resultCard}
                  onPress={() => onSelectMember?.(member)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.avatarCircle, { backgroundColor: '#B87333' }]}>
                    <Text style={styles.avatarText}>{getInitials(member.name)}</Text>
                  </View>
                  <View style={styles.resultTextContainer}>
                    {renderHighlightedText(
                      member.name,
                      styles.resultTitle,
                      styles.highlightedText
                    )}
                    <Text style={styles.resultSubtitle} numberOfLines={1}>
                      {member.relationship}
                      {member.status ? ` · ${member.status}` : ''}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={18} color="#6B7C93" />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* EVENTS Section */}
          {showEvents && (
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>EVENTS</Text>
              {results.events.map((event) => (
                <TouchableOpacity
                  key={`event-${event.id}`}
                  style={styles.resultCard}
                  onPress={() => onSelectEvent?.(event)}
                  activeOpacity={0.7}
                >
                  <View style={styles.iconCircle}>
                    <Feather name="calendar" size={18} color="#4A90E2" />
                  </View>
                  <View style={styles.resultTextContainer}>
                    {renderHighlightedText(
                      event.title,
                      styles.resultTitle,
                      styles.highlightedText
                    )}
                    <Text style={styles.resultSubtitle} numberOfLines={1}>
                      {event.dateTime}
                      {event.location ? ` · ${event.location}` : ''}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={18} color="#6B7C93" />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* TASKS Section */}
          {showTasks && (
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>TASKS</Text>
              {results.tasks.map((task) => (
                <TouchableOpacity
                  key={`task-${task.id}`}
                  style={styles.resultCard}
                  onPress={() => onSelectTask?.(task)}
                  activeOpacity={0.7}
                >
                  <View style={styles.iconCircle}>
                    <Feather name="check-square" size={18} color="#4A90E2" />
                  </View>
                  <View style={styles.resultTextContainer}>
                    {renderHighlightedText(
                      task.title,
                      styles.resultTitle,
                      styles.highlightedText
                    )}
                    <Text style={styles.resultSubtitle} numberOfLines={1}>
                      {task.dueDate}
                      {task.assignees ? ` · ${task.assignees}` : ''}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={18} color="#6B7C93" />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* DOCUMENTS Section */}
          {showDocuments && (
            <View style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>DOCUMENTS</Text>
              {results.documents.map((doc) => (
                <TouchableOpacity
                  key={`doc-${doc.id}`}
                  style={styles.resultCard}
                  onPress={() => onSelectDocument?.(doc)}
                  activeOpacity={0.7}
                >
                  <View style={styles.iconCircle}>
                    <Feather name="file-text" size={18} color="#4A90E2" />
                  </View>
                  <View style={styles.resultTextContainer}>
                    {renderHighlightedText(
                      doc.title,
                      styles.resultTitle,
                      styles.highlightedText
                    )}
                    <Text style={styles.resultSubtitle} numberOfLines={1}>
                      {doc.type}
                      {doc.scannedDate ? ` · Scanned ${doc.scannedDate}` : ''}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={18} color="#6B7C93" />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

export default SearchScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#081426',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#122440',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBarContainer: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#FF8A00',
    backgroundColor: '#0D1D36',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: RFValue(15),
    fontFamily: Fonts.medium,
    color: Colors.white,
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 4,
  },
  tabsContainer: {
    paddingBottom: 14,
  },
  tabsScrollContent: {
    paddingHorizontal: 16,
    gap: 10,
  },
  tabPill: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#122440',
    borderWidth: 1,
    borderColor: '#1F3352',
  },
  tabPillActive: {
    backgroundColor: '#FF8A00',
    borderColor: '#FF8A00',
  },
  tabPillText: {
    fontSize: RFValue(13),
    fontFamily: Fonts.medium,
    color: '#8E9CAE',
  },
  tabPillTextActive: {
    color: Colors.white,
    fontFamily: Fonts.semiBold,
  },
  resultsScroll: {
    flex: 1,
  },
  resultsContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  sectionBlock: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: RFValue(12),
    fontFamily: Fonts.bold,
    color: '#6B7C93',
    letterSpacing: 1.2,
    marginBottom: 10,
    marginTop: 6,
  },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#122440',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1A2F4C',
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    fontSize: RFValue(15),
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#0D1D36',
    borderWidth: 1,
    borderColor: '#1F3352',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  resultTextContainer: {
    flex: 1,
    marginRight: 8,
  },
  resultTitle: {
    fontSize: RFValue(14),
    fontFamily: Fonts.medium,
    color: Colors.white,
    marginBottom: 3,
  },
  highlightedText: {
    color: '#FF8A00',
    fontFamily: Fonts.bold,
  },
  resultSubtitle: {
    fontSize: RFValue(12),
    fontFamily: Fonts.regular,
    color: '#8E9CAE',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingTop: 80,
  },
  loadingText: {
    marginTop: 16,
    fontSize: RFValue(13),
    fontFamily: Fonts.regular,
    color: '#8E9CAE',
  },
  emptyTitle: {
    fontSize: RFValue(17),
    fontFamily: Fonts.semiBold,
    color: Colors.white,
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: RFValue(13),
    fontFamily: Fonts.regular,
    color: '#8E9CAE',
    textAlign: 'center',
    lineHeight: 20,
  },
});
