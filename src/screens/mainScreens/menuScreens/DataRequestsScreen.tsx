import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { DataRequestsSkeleton } from '../../../components/SkeletonLoader';
import {
  DataRequestApiItem,
  DataRequestKind,
  DataRequestStatus,
} from '../../../services/dataRequestsServices';
import { fetchDataRequestsThunk } from '../../../redux/features/dataRequests/dataRequestsSlice';
import { getProfile } from '../../../redux/features/mobileFlow/authSlice';
import { formatDateIST } from './ConsentLedgerScreen';
import { DataRequestFlowModal } from './DataRequestFlowModal';
import { useOptionalRedux } from './profileHelpers';

export interface DataRequestsScreenProps {
  onBack?: () => void;
  onExportData?: () => void;
  onCorrectData?: () => void;
  onEraseData?: () => void;
  onDeleteAccount?: () => void;
  onRequestDetail?: (requestId: string) => void;
}

const getDefaultKindTitle = (kind: DataRequestKind): string => {
  switch (kind) {
    case 'EXPORT':
      return 'Export my data';
    case 'CORRECT':
      return 'Correct my data';
    case 'ERASE':
      return 'Erase my data';
  }
};

const getKindIcon = (kind: DataRequestKind): string => {
  switch (kind) {
    case 'EXPORT':
      return 'download';
    case 'CORRECT':
      return 'edit-3';
    case 'ERASE':
      return 'trash-2';
  }
};

export const getDataRequestStatusBadge = (
  status: DataRequestStatus
): { label: string; borderColor: string; textColor: string } => {
  switch (status) {
    case 'READY':
      return {
        label: 'Ready',
        borderColor: '#4ECDC4',
        textColor: '#4ECDC4',
      };
    case 'DONE':
      return {
        label: 'Done',
        borderColor: '#6FD9A6',
        textColor: '#6FD9A6',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        borderColor: '#4B5B73',
        textColor: '#9AA8BC',
      };
    case 'EXPIRED':
      return {
        label: 'Expired',
        borderColor: '#F26B6B',
        textColor: '#F26B6B',
      };
    case 'IN_PROGRESS':
    default:
      return {
        label: 'In progress',
        borderColor: '#F7C08E',
        textColor: '#F7C08E',
      };
  }
};

export const formatDataRequestSubtitle = (item: DataRequestApiItem): string => {
  const requested = formatDateIST(item.receivedAt);
  const base = requested ? `Requested ${requested}` : 'Requested';

  if (item.status === 'DONE' && item.doneAt) {
    return `${base} · Done ${formatDateIST(item.doneAt)}`;
  }
  if (item.status === 'CANCELLED' && item.cancelledAt) {
    return `${base} · Cancelled ${formatDateIST(item.cancelledAt)}`;
  }
  if (item.status === 'READY' && item.downloadExpiresAt) {
    return `${base} · Expires ${formatDateIST(item.downloadExpiresAt)}`;
  }
  return base;
};

export const DataRequestsScreen: React.FC<DataRequestsScreenProps> = ({
  onBack,
  onExportData,
  onCorrectData,
  onEraseData,
  onDeleteAccount,
  onRequestDetail,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch, hasStore } = useOptionalRedux();

  const drState = (reduxState as any)?.dataRequests;
  const requests: DataRequestApiItem[] = drState?.requests ?? [];
  const replyWithinDays: number = drState?.replyWithinDays ?? 30;
  const pagination = drState?.pagination ?? { hasMore: false, nextCursor: null };
  const hasLoaded: boolean = drState?.hasLoaded ?? false;
  const loading: boolean = drState?.loading ?? false;
  const loadingMore: boolean = drState?.loadingMore ?? false;

  const [refreshing, setRefreshing] = useState(false);
  const [flowKind, setFlowKind] = useState<DataRequestKind | null>(null);

  useEffect(() => {
    if (!dispatch) return;
    dispatch(fetchDataRequestsThunk({ limit: 20 }));
    if (!reduxState?.auth?.user) {
      dispatch(getProfile());
    }
  }, [dispatch, reduxState?.auth?.user]);

  const handleRefresh = useCallback(async () => {
    if (!dispatch) return;
    setRefreshing(true);
    try {
      await dispatch(fetchDataRequestsThunk({ limit: 20 }));
    } finally {
      setRefreshing(false);
    }
  }, [dispatch]);

  const handleLoadMore = useCallback(() => {
    if (!dispatch || loadingMore || !pagination?.hasMore || !pagination?.nextCursor) {
      return;
    }
    dispatch(
      fetchDataRequestsThunk({
        limit: 20,
        before: pagination.nextCursor,
      })
    );
  }, [dispatch, loadingMore, pagination]);

  const handleActionPress = (
    kind: DataRequestKind,
    customHandler?: () => void
  ) => {
    if (customHandler) {
      customHandler();
      return;
    }
    if (hasStore) {
      setFlowKind(kind);
    }
  };

  const showInitialSkeleton = hasStore && loading && !hasLoaded && requests.length === 0;

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <StatusBar barStyle="light-content" />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={onBack}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Feather name="chevron-left" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.topBarTitle}>Data requests</Text>

        <View style={styles.topBarRightPlaceholder} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 32 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          dispatch ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#F0923A"
              colors={['#F0923A']}
            />
          ) : undefined
        }
      >
        <Text style={styles.headerSubtitle}>
          Ask for a copy of your data, fix something that’s wrong, or ask us to
          erase it.
        </Text>

        {/* Action Options Card */}
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => handleActionPress('EXPORT', onExportData)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Export my data"
          >
            <View style={[styles.iconBox, { borderColor: '#4ECDC4' }]}>
              <Feather name="download" size={18} color="#4ECDC4" />
            </View>
            <View style={styles.actionInfo}>
              <Text style={styles.actionTitle}>Export my data</Text>
              <Text style={styles.actionSubtitle}>
                Get a copy of everything you’ve added
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color="#5D6C83" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => handleActionPress('CORRECT', onCorrectData)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Correct my data"
          >
            <View style={[styles.iconBox, { borderColor: '#5B9BF1' }]}>
              <Feather name="edit-3" size={18} color="#5B9BF1" />
            </View>
            <View style={styles.actionInfo}>
              <Text style={styles.actionTitle}>Correct my data</Text>
              <Text style={styles.actionSubtitle}>Tell us what’s wrong</Text>
            </View>
            <Feather name="chevron-right" size={18} color="#5D6C83" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => handleActionPress('ERASE', onEraseData)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Erase my data"
          >
            <View style={[styles.iconBox, { borderColor: '#FF5A5A' }]}>
              <Feather name="trash-2" size={18} color="#FF5A5A" />
            </View>
            <View style={styles.actionInfo}>
              <Text style={[styles.actionTitle, { color: '#FF5A5A' }]}>
                Erase my data
              </Text>
              <Text style={styles.actionSubtitle}>
                Delete some data, or your whole account
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color="#5D6C83" />
          </TouchableOpacity>
        </View>

        {/* Section: YOUR REQUESTS */}
        <Text style={styles.sectionHeading}>YOUR REQUESTS</Text>

        {!hasStore ? (
          /* Standalone preview fallback (used only when rendered outside Redux in unit tests) */
          <View style={styles.card}>
            <TouchableOpacity
              style={styles.requestRow}
              onPress={() => onRequestDetail?.('DR-20261102-0042')}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Export my data, in progress"
            >
              <View style={[styles.iconBox, { borderColor: '#354154' }]}>
                <Feather name="download" size={18} color="#8A97AB" />
              </View>
              <View style={styles.actionInfo}>
                <Text style={styles.actionTitle}>Export my data</Text>
                <Text style={styles.actionSubtitle}>Requested Mon, 2 Nov</Text>
              </View>
              <View style={styles.badgeInProgress}>
                <Text style={styles.badgeInProgressText}>In progress</Text>
              </View>
              <Feather
                name="chevron-right"
                size={18}
                color="#5D6C83"
                style={{ marginLeft: 8 }}
              />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.requestRow}
              onPress={() => onRequestDetail?.('DR-20260914-0019')}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Correct date of birth, done"
            >
              <View style={[styles.iconBox, { borderColor: '#354154' }]}>
                <Feather name="edit-3" size={18} color="#8A97AB" />
              </View>
              <View style={styles.actionInfo}>
                <Text style={styles.actionTitle}>Correct date of birth</Text>
                <Text style={styles.actionSubtitle}>
                  Requested 14 Sep · Done 15 Sep
                </Text>
              </View>
              <View style={styles.badgeDone}>
                <Text style={styles.badgeDoneText}>Done</Text>
              </View>
              <Feather
                name="chevron-right"
                size={18}
                color="#5D6C83"
                style={{ marginLeft: 8 }}
              />
            </TouchableOpacity>
          </View>
        ) : showInitialSkeleton ? (
          <DataRequestsSkeleton />
        ) : requests.length === 0 ? (
          <View style={styles.emptyCard}>
            <Feather
              name="inbox"
              size={28}
              color="#5D6C83"
              style={{ marginBottom: 10 }}
            />
            <Text style={styles.emptyTitle}>No data requests yet</Text>
            <Text style={styles.emptySubtitle}>
              Your export, correction, and erasure requests will appear here.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            {requests.map((item, idx) => {
              const title = item.subject?.trim() || getDefaultKindTitle(item.kind);
              const icon = getKindIcon(item.kind);
              const badge = getDataRequestStatusBadge(item.status);
              const subtitle = formatDataRequestSubtitle(item);

              return (
                <React.Fragment key={item.id}>
                  {idx > 0 && <View style={styles.divider} />}
                  <TouchableOpacity
                    style={styles.requestRow}
                    onPress={() => onRequestDetail?.(item.id)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`${title}, ${badge.label}`}
                  >
                    <View style={[styles.iconBox, { borderColor: '#354154' }]}>
                      <Feather name={icon as any} size={18} color="#8A97AB" />
                    </View>
                    <View style={styles.actionInfo}>
                      <Text style={styles.actionTitle} numberOfLines={1}>
                        {title}
                      </Text>
                      <Text style={styles.actionSubtitle} numberOfLines={1}>
                        {subtitle}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusBadge,
                        { borderColor: badge.borderColor },
                      ]}
                    >
                      <Text
                        style={[styles.statusBadgeText, { color: badge.textColor }]}
                      >
                        {badge.label}
                      </Text>
                    </View>
                    <Feather
                      name="chevron-right"
                      size={18}
                      color="#5D6C83"
                      style={{ marginLeft: 8 }}
                    />
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}
          </View>
        )}

        {hasStore && pagination?.hasMore ? (
          <TouchableOpacity
            style={styles.loadMoreBtn}
            onPress={handleLoadMore}
            disabled={loadingMore}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Load more requests"
          >
            {loadingMore ? (
              <ActivityIndicator size="small" color="#F0923A" />
            ) : (
              <Text style={styles.loadMoreText}>Load more</Text>
            )}
          </TouchableOpacity>
        ) : null}

        <Text style={styles.footerText}>
          We reply to every request within {replyWithinDays} days.
        </Text>
      </ScrollView>

      {hasStore && flowKind ? (
        <DataRequestFlowModal
          visible={Boolean(flowKind)}
          kind={flowKind}
          onClose={() => setFlowKind(null)}
          onDeleteAccountPress={onDeleteAccount}
          onRequestCreated={(created) => {
            if (created?.id) {
              onRequestDetail?.(created.id);
            }
          }}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1A2F',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: '#0B1A2F',
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#233348',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  topBarTitle: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  topBarRightPlaceholder: {
    width: 44,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#8A97AB',
    lineHeight: 20,
    marginBottom: 20,
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 24,
  },
  emptyCard: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    paddingHorizontal: 24,
    paddingVertical: 30,
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#8A97AB',
    textAlign: 'center',
    lineHeight: 19,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  actionInfo: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  actionTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  actionSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 72,
  },
  sectionHeading: {
    fontSize: 13,
    fontFamily: 'Roboto-Bold',
    color: '#8A97AB',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  requestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  statusBadgeText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
  },
  badgeInProgress: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F7C08E',
    backgroundColor: 'transparent',
  },
  badgeInProgressText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#F7C08E',
  },
  badgeDone: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#6FD9A6',
    backgroundColor: 'transparent',
  },
  badgeDoneText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: '#6FD9A6',
  },
  loadMoreBtn: {
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#2B4060',
    marginBottom: 14,
  },
  loadMoreText: {
    fontSize: 13,
    fontFamily: 'Roboto-SemiBold',
    color: '#F0923A',
  },
  footerText: {
    fontSize: 13,
    color: '#8A97AB',
    textAlign: 'center',
    marginTop: 8,
  },
});
