import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContext } from '@react-navigation/native';
import { SkeletonBox } from '../../../components/SkeletonLoader';
import Feather from '@react-native-vector-icons/feather';
import { useAppDispatch, useAppSelector } from '../../../redux';
import { getMyFamilyBasicThunk } from '../../../redux/features/family/familySlice';
import {
  fetchVaultHomeThunk,
  fetchVaultLifeProfileDocsThunk,
} from '../../../redux/features/vault/vaultSlice';
import lifeProfileServices from '../../../services/lifeProfileServices';
import ImportantDocumentsScreen from '../../completeProfileScreens/importantDocmentsScreens/ImportantDocumentsScreen';
import {
  formatDisplayDateFromIso,
  formatDocumentNumberForDisplay,
} from '../../completeProfileScreens/importantDocmentsScreens/documentPayloadUtils';
import VaultDialog, { INITIAL_VAULT_DIALOG_STATE, VaultDialogState } from './VaultDialog';
import {
  extractVaultMembersFromFamilyState,
  formatInrAmount,
  formatOwnedDocTitle,
  isJestTestEnv,
  scheduleVaultAfterTransition,
} from './vaultApiHelpers';

/**
 * A Life Profile document (passport, Aadhaar, PAN, licence, visa, insurance…) opened from the Vault.
 * The Vault has no API of its own for these: Edit opens the type's form, which saves through
 * PATCH /family/members/:memberId/life-profile, and Delete calls DELETE /family/documents/:id. The row the
 * Vault already has (list, alert or recent) draws the screen at once; the full document
 * (GET life-profile?section=documents&documentId=) then fills in the photo, number, reminders
 * and who can see it. The number is shown exactly as the backend sends it.
 */
export interface VaultDocumentDetailScreenProps {
  /** The Vault row: a life-profile-documents entry, a home alert row or a recent row. */
  item: any;
  onBack?: () => void;
  onDeleted?: (deletedId: string) => void;
  /**
   * Opens the document's edit form as its own screen (stack route or vault modal step), with the
   * full document so the form is prefilled on its first frame. Without it the form opens in place.
   */
  onEdit?: (args: { memberId: string; document: any }) => void;
}

const TYPE_ICON: Record<string, string> = {
  PASSPORT: 'book',
  VISA: 'globe',
  DRIVING_LICENCE: 'truck',
  DRIVING_LICENSE: 'truck',
  AADHAAR: 'credit-card',
  PAN: 'credit-card',
  INSURANCE: 'shield',
};

const NUMBER_LABEL: Record<string, string> = {
  PASSPORT: 'Passport number',
  VISA: 'Visa number',
  DRIVING_LICENCE: 'Licence number',
  DRIVING_LICENSE: 'Licence number',
  AADHAAR: 'Aadhaar number',
  PAN: 'PAN number',
  INSURANCE: 'Policy number',
};

const VISA_TYPE_LABEL: Record<string, string> = {
  TOURIST_OR_BUSINESS: 'Tourist / Business',
  STUDENT: 'Student',
  WORK: 'Work',
  OTHER: 'Other',
};

const VEHICLE_CLASS_LABEL: Record<string, string> = {
  CAR_LMV: 'Car (LMV)',
  TWO_WHEELER_MCWG: 'Two-wheeler with gear',
  TWO_WHEELER_MCWOG: 'Two-wheeler without gear',
  COMMERCIAL: 'Commercial',
};

const VISIBILITY_TEXT: Record<string, { label: string; description: string }> = {
  ONLY_ME: { label: 'Only me', description: 'Only the owner can see these details.' },
  ADULTS: { label: 'Adults only', description: 'Adults in the family can see these details.' },
  EVERYONE: { label: 'Everyone', description: 'Everyone in the family can see these details.' },
};

const titleCase = (value?: string | null) =>
  String(value || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const formatLeadDays = (days: number): string => {
  if (days >= 365 && days % 365 === 0) return days === 365 ? '1 year' : `${days / 365} years`;
  if (days >= 28 && days % 30 === 0) return days === 30 ? '1 month' : `${days / 30} months`;
  if (days % 7 === 0) return days === 7 ? '1 week' : `${days / 7} weeks`;
  return days === 1 ? '1 day' : `${days} days`;
};

const todayKey = () => {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};

/** Days from today to a YYYY-MM-DD (or ISO) day; negative once it is past. */
export const daysUntil = (iso?: string | null): number | null => {
  if (!iso) return null;
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const target = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Math.round((target - todayKey()) / 86400000);
};

export const describeExpiry = (days: number | null, expiresOn?: string | null) => {
  if (days === null) return null;
  if (days < 0) {
    const ago = Math.abs(days);
    return { text: `Expired ${ago} day${ago === 1 ? '' : 's'} ago`, tone: 'danger' as const };
  }
  if (days === 0) return { text: 'Expires today', tone: 'danger' as const };
  if (days <= 90) return { text: `Expires in ${days} day${days === 1 ? '' : 's'}`, tone: 'warning' as const };
  return { text: `Valid till ${formatDisplayDateFromIso(expiresOn)}`, tone: 'ok' as const };
};

/** Types whose Life Profile form can edit them. */
const EDITABLE_TYPES = ['PASSPORT', 'VISA', 'DRIVING_LICENCE', 'AADHAAR', 'PAN', 'INSURANCE'];

const isPdf = (url?: string | null, name?: string | null) =>
  Boolean((name && /\.pdf$/i.test(name)) || (url && /\.pdf(\?|$)/i.test(url)));

export const VaultDocumentDetailScreen: React.FC<VaultDocumentDetailScreenProps> = ({
  item,
  onBack,
  onDeleted,
  onEdit,
}) => {
  const insets = useSafeAreaInsets();
  // Undefined outside a navigator (e.g. tests), unlike useNavigation, which throws there.
  const navigation: any = useContext(NavigationContext);
  const dispatch = useAppDispatch();
  const familyState = useAppSelector((state) => state.family);
  const members = useMemo(() => extractVaultMembersFromFamilyState(familyState), [familyState]);

  const documentId: string = item?.id || '';
  const memberId: string | undefined =
    item?.memberId ?? item?.member?.id ?? item?.addedBy?.id ?? undefined;

  const [detail, setDetail] = useState<any>(null);
  // Owner, or guardian of a member with no login (privacy.canEdit): may edit and delete.
  const [canManage, setCanManage] = useState(false);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(Boolean(documentId && memberId));
  const [loadError, setLoadError] = useState<string | null>(
    documentId && memberId ? null : 'This document could not be opened.'
  );
  const [refreshing, setRefreshing] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [dialog, setDialog] = useState<VaultDialogState>(INITIAL_VAULT_DIALOG_STATE);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadDetail = useCallback(async () => {
    if (!documentId || !memberId) return;
    try {
      const res: any = await lifeProfileServices.getDocumentDetail(memberId, documentId);
      if (!mountedRef.current) return;
      const doc = res?.data?.documents ?? res?.documents ?? null;
      if (!doc || doc.locked) {
        setLoadError(
          doc?.locked
            ? 'Health & ID consent is needed before these details can be shown.'
            : 'This document could not be found.'
        );
      } else {
        setDetail(doc);
        setLoadError(null);
      }
      setCanManage(Boolean(res?.privacy?.canEdit));
    } catch (err: any) {
      if (!mountedRef.current) return;
      const msg = err?.response?.data?.message;
      setLoadError(
        (Array.isArray(msg) ? msg.join(', ') : msg) || 'Could not load this document. Pull down to retry.'
      );
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [documentId, memberId]);

  // One fetch when the screen opens; family names are fetched once only if missing.
  useEffect(() => {
    const cancel = scheduleVaultAfterTransition(() => {
      loadDetail();
      if (members.length === 0 && !isJestTestEnv()) {
        dispatch(getMyFamilyBasicThunk());
      }
    });
    return cancel;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadDetail]);

  // Leaving the edit form (saved or closed) shows the document again with what was saved.
  const closeEditor = useCallback(() => {
    setEditing(false);
    loadDetail();
    dispatch(fetchVaultHomeThunk(30));
    dispatch(fetchVaultLifeProfileDocsThunk(undefined));
  }, [dispatch, loadDetail]);

  // Coming back from the edit screen (stack route): show what was saved.
  const seenFocusRef = useRef(false);
  useEffect(() => {
    if (!navigation?.addListener) return;
    return navigation.addListener('focus', () => {
      if (!seenFocusRef.current) {
        seenFocusRef.current = true;
        return;
      }
      loadDetail();
      dispatch(fetchVaultHomeThunk(30));
      dispatch(fetchVaultLifeProfileDocsThunk(undefined));
    });
  }, [navigation, loadDetail, dispatch]);

  const openEditor = () => {
    if (!detail || !memberId) return;
    if (onEdit) {
      onEdit({ memberId, document: { ...detail, id: detail.id || documentId } });
    } else {
      setEditing(true);
    }
  };

  useEffect(() => {
    if (!editing) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeEditor();
      return true;
    });
    return () => sub.remove();
  }, [editing, closeEditor]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadDetail();
    } finally {
      setRefreshing(false);
    }
  }, [loadDetail]);

  const memberName = useCallback(
    (id?: string | null) => members.find((m) => m.id === id)?.name,
    [members]
  );

  const type = String(detail?.type || item?.type || item?.group || '').toUpperCase();
  const ownerName: string =
    item?.memberName ||
    item?.member?.fullName ||
    item?.addedBy?.fullName ||
    memberName(detail?.ownerMemberId || memberId) ||
    '';
  const title =
    type === 'INSURANCE' && (detail?.planName || item?.planName)
      ? `${ownerName ? `${ownerName}'s ` : ''}${detail?.planName || item?.planName}`
      : type
      ? formatOwnedDocTitle(ownerName, type)
      : item?.title || 'Document';

  const expiresOn: string | null = detail?.expiresOn || item?.expiresOn || (item?.field === 'expiresOn' ? item?.on : null) || null;
  const issuedOn: string | null = detail?.issuedOn || item?.issuedOn || null;
  const days =
    typeof item?.daysRemaining === 'number' && !detail
      ? item.daysRemaining
      : typeof item?.daysLeft === 'number' && !detail
      ? item.daysLeft
      : daysUntil(expiresOn);
  const expiry = describeExpiry(days, expiresOn);

  const numberDisplay =
    detail?.number || item?.last4
      ? formatDocumentNumberForDisplay(detail?.number, detail ? undefined : item?.last4)
      : null;

  const fileUrl: string | null = detail?.fileUrl || null;
  const backFileUrl: string | null = detail?.backFileUrl || null;
  const hasAnyFile = Boolean(
    fileUrl || backFileUrl || detail?.fileName || detail?.backFileName || item?.hasFile
  );

  const openFile = async (url: string | null, name?: string | null, label?: string) => {
    if (!url) {
      setDialog({
        visible: true,
        type: 'warning',
        iconName: 'lock',
        title: 'Photo not available',
        description: 'Only the owner can open the photo of this document.',
        primaryButtonText: 'OK',
      });
      return;
    }
    if (!isPdf(url, name)) {
      setPreviewImage({ url, title: label || title });
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      setDialog({
        visible: true,
        type: 'warning',
        iconName: 'file-text',
        title: 'Cannot open document',
        description: 'The document could not be opened on this device.',
        primaryButtonText: 'OK',
      });
    }
  };

  const handleDelete = () => {
    if (!documentId) return;
    setDialog({
      visible: true,
      type: 'danger',
      iconName: 'trash-2',
      title: `Delete ${title}?`,
      description: 'This removes the document, its photos and its reminders from the Life Profile and the Vault.',
      primaryButtonText: 'Delete',
      secondaryButtonText: 'Cancel',
      onConfirm: async () => {
        setDialog((prev) => ({ ...prev, loading: true }));
        try {
          await lifeProfileServices.deleteDocument(documentId);
          setDialog(INITIAL_VAULT_DIALOG_STATE);
          dispatch(fetchVaultHomeThunk(30));
          dispatch(fetchVaultLifeProfileDocsThunk(undefined));
          onDeleted?.(documentId);
          onBack?.();
        } catch (err: any) {
          const msg = err?.response?.data?.message;
          setDialog({
            visible: true,
            type: 'danger',
            iconName: 'alert-circle',
            title: 'Delete failed',
            description:
              (Array.isArray(msg) ? msg.join(', ') : msg) || 'Could not delete this document.',
            primaryButtonText: 'OK',
          });
        }
      },
    });
  };

  // Rows shown for this type; each only when the backend sent a value.
  const rows: Array<{ icon: string; label: string; value: string; locked?: boolean }> = [];
  const push = (icon: string, label: string, value?: string | null, locked?: boolean) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      rows.push({ icon, label, value: String(value), locked });
    }
  };
  if (numberDisplay) {
    push('hash', NUMBER_LABEL[type] || 'Document number', numberDisplay.text, numberDisplay.isMasked);
  }
  push('user', 'Name on document', detail?.nameOnDocument);
  push('gift', 'Date of birth', detail?.dateOfBirth ? formatDisplayDateFromIso(detail.dateOfBirth) : null);
  if (type === 'VISA') {
    push('map-pin', 'Country', detail?.country || item?.country);
    push('tag', 'Visa type', VISA_TYPE_LABEL[detail?.visaType] || titleCase(detail?.visaType));
    push('repeat', 'Entries', detail?.visaEntries ? titleCase(detail.visaEntries) : null);
    push('link', 'Linked passport', detail?.linkedDocumentLast4 ? `•••• ${detail.linkedDocumentLast4}` : null);
  }
  if (type === 'DRIVING_LICENCE' || type === 'DRIVING_LICENSE') {
    const classes: string[] = Array.isArray(detail?.vehicleClasses) ? detail.vehicleClasses : [];
    push('truck', 'Vehicle classes', classes.map((c) => VEHICLE_CLASS_LABEL[c] || titleCase(c)).join(', '));
  }
  if (type === 'INSURANCE') {
    const insurer = detail?.insurer || item?.insurer;
    const insType = detail?.insuranceType || item?.insuranceType;
    push('briefcase', 'Insurer', insurer);
    push('tag', 'Plan', detail?.planName || item?.planName);
    push('layers', 'Insurance type', insType ? titleCase(insType) : null);
    const sum = detail?.sumInsured ?? item?.sumInsured;
    const premium = detail?.annualPremium ?? item?.annualPremium;
    push('dollar-sign', 'Sum insured', typeof sum === 'number' ? formatInrAmount(sum) : null);
    push('credit-card', 'Annual premium', typeof premium === 'number' ? formatInrAmount(premium) : null);
    const covered: string[] = detail?.coveredMemberIds || item?.coveredMemberIds || [];
    push('users', 'Covers', covered.map((id) => memberName(id)).filter(Boolean).join(', '));
  }
  push(
    'calendar',
    'Issued',
    issuedOn
      ? `${formatDisplayDateFromIso(issuedOn)}${detail?.issuedAt ? ` · ${detail.issuedAt}` : ''}`
      : detail?.issuedAt
  );
  push('clock', 'Expires', expiresOn ? formatDisplayDateFromIso(expiresOn) : null);
  push(
    'clock',
    'Commercial validity',
    detail?.commercialExpiresOn ? formatDisplayDateFromIso(detail.commercialExpiresOn) : null
  );

  const leadDays: number[] = Array.isArray(detail?.reminderLeadDays) ? detail.reminderLeadDays : [];
  const remindNames = (Array.isArray(detail?.remindMemberIds) ? detail.remindMemberIds : [])
    .map((id: string) => memberName(id))
    .filter(Boolean)
    .join(', ');
  const showsReminders = Boolean(detail && 'reminderLeadDays' in detail);
  const visibility = VISIBILITY_TEXT[String(detail?.visibility || 'ONLY_ME').toUpperCase()] || VISIBILITY_TEXT.ONLY_ME;
  const expiryColor =
    expiry?.tone === 'danger' ? '#EF4444' : expiry?.tone === 'warning' ? '#F0923A' : '#6FD9A6';

  const canEditType = EDITABLE_TYPES.includes(type);

  if (editing && memberId) {
    return (
      <ImportantDocumentsScreen
        memberId={memberId}
        initialEditDocument={{ ...detail, id: detail?.id || documentId }}
        onBack={closeEditor}
      />
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          activeOpacity={0.7}
          style={styles.circleBtn}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Feather name="chevron-left" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: (canManage ? 110 : 40) + insets.bottom }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#F0923A"
            colors={['#F0923A']}
          />
        }
      >
        <View style={styles.summaryCard}>
          <View style={styles.summaryIcon}>
            <Feather name={(TYPE_ICON[type] || 'file-text') as any} size={22} color="#5B9BF1" />
          </View>
          <View style={styles.summaryInfo}>
            <Text style={styles.summaryTitle} numberOfLines={2}>
              {title}
            </Text>
            <Text style={styles.summarySubtitle}>
              {ownerName ? `Owner · ${ownerName}` : 'Life Profile document'}
            </Text>
          </View>
        </View>

        {expiry && (
          <View style={[styles.statusPill, { borderColor: expiryColor }]}>
            <Feather name={expiry.tone === 'ok' ? 'check-circle' : 'alert-triangle'} size={15} color={expiryColor} />
            <Text style={[styles.statusText, { color: expiryColor }]}>{expiry.text}</Text>
          </View>
        )}

        {hasAnyFile && (
          <View>
            <TouchableOpacity
              style={styles.docCard}
              activeOpacity={0.8}
              onPress={() => openFile(fileUrl, detail?.fileName, `${title} (front)`)}
              accessibilityRole="button"
              accessibilityLabel="View document photo"
            >
              {fileUrl && !isPdf(fileUrl, detail?.fileName) ? (
                <Image source={{ uri: fileUrl }} style={styles.docThumbImage} resizeMode="cover" />
              ) : (
                <View style={styles.docThumbnail}>
                  <Feather name={fileUrl ? 'file-text' : 'lock'} size={20} color="#64748B" />
                </View>
              )}
              <View style={styles.docInfo}>
                <Text style={styles.docTitle} numberOfLines={1}>
                  {detail?.fileName || item?.fileName || 'Document photo'}
                </Text>
                <Text style={styles.docSubtitle}>
                  {fileUrl ? 'Front · Tap to view' : loading ? 'Loading…' : 'Only the owner can open it'}
                </Text>
              </View>
              <Feather name={fileUrl ? 'maximize-2' : 'lock'} size={18} color="#8A97AB" />
            </TouchableOpacity>

            {Boolean(backFileUrl || detail?.backFileName) && (
              <TouchableOpacity
                style={styles.docCard}
                activeOpacity={0.8}
                onPress={() => openFile(backFileUrl, detail?.backFileName, `${title} (back)`)}
                accessibilityRole="button"
                accessibilityLabel="View back photo"
              >
                {backFileUrl && !isPdf(backFileUrl, detail?.backFileName) ? (
                  <Image source={{ uri: backFileUrl }} style={styles.docThumbImage} resizeMode="cover" />
                ) : (
                  <View style={styles.docThumbnail}>
                    <Feather name={backFileUrl ? 'file-text' : 'lock'} size={20} color="#64748B" />
                  </View>
                )}
                <View style={styles.docInfo}>
                  <Text style={styles.docTitle} numberOfLines={1}>
                    {detail?.backFileName || 'Back side'}
                  </Text>
                  <Text style={styles.docSubtitle}>{backFileUrl ? 'Back · Tap to view' : 'Only the owner can open it'}</Text>
                </View>
                <Feather name={backFileUrl ? 'maximize-2' : 'lock'} size={18} color="#8A97AB" />
              </TouchableOpacity>
            )}
          </View>
        )}

        <Text style={styles.sectionLabel}>DETAILS</Text>
        <View style={styles.card}>
          {rows.map((row, idx) => (
            <View key={`${row.label}-${idx}`}>
              {idx > 0 && <View style={styles.divider} />}
              <View style={styles.fieldRow}>
                <View style={styles.fieldIcon}>
                  <Feather name={row.icon as any} size={17} color="#8E9BAE" />
                </View>
                <View style={styles.fieldContent}>
                  <Text style={styles.fieldLabel}>{row.label}</Text>
                  <Text style={styles.fieldValue}>{row.value}</Text>
                </View>
                {row.locked ? <Feather name="lock" size={15} color="#64748B" /> : null}
              </View>
            </View>
          ))}
          {loading && !detail ? (
            <View style={styles.skeletonWrap}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={styles.skeletonRow}>
                  <SkeletonBox width={28} height={28} borderRadius={8} />
                  <View style={styles.skeletonText}>
                    <SkeletonBox width="35%" height={10} />
                    <SkeletonBox width="65%" height={14} style={styles.skeletonGap} />
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {!loading && rows.length === 0 ? (
            <Text style={styles.emptyText}>No details saved for this document.</Text>
          ) : null}
        </View>

        {loadError ? (
          <View style={styles.errorBox}>
            <Feather name="alert-circle" size={16} color="#F0923A" />
            <Text style={styles.errorText}>{loadError}</Text>
          </View>
        ) : null}

        {showsReminders && (
          <>
            <Text style={styles.sectionLabel}>REMINDERS</Text>
            <View style={styles.card}>
              <View style={styles.fieldRow}>
                <View style={styles.fieldIcon}>
                  <Feather name="bell" size={17} color="#8E9BAE" />
                </View>
                <View style={styles.fieldContent}>
                  <Text style={styles.fieldLabel}>Remind before it expires</Text>
                  <Text style={styles.fieldValue}>
                    {leadDays.length ? leadDays.map(formatLeadDays).join(', ') : 'Reminders off'}
                  </Text>
                </View>
              </View>
              {leadDays.length > 0 && Boolean(remindNames) && (
                <>
                  <View style={styles.divider} />
                  <View style={styles.fieldRow}>
                    <View style={styles.fieldIcon}>
                      <Feather name="users" size={17} color="#8E9BAE" />
                    </View>
                    <View style={styles.fieldContent}>
                      <Text style={styles.fieldLabel}>Who gets reminded</Text>
                      <Text style={styles.fieldValue}>{remindNames}</Text>
                    </View>
                  </View>
                </>
              )}
              <View style={styles.divider} />
              <View style={styles.fieldRow}>
                <View style={styles.fieldIcon}>
                  <Feather name="check-square" size={17} color="#8E9BAE" />
                </View>
                <View style={styles.fieldContent}>
                  <Text style={styles.fieldLabel}>Renewal task</Text>
                  <Text style={styles.fieldValue}>
                    {detail?.autoRenewalTask ? 'Added automatically' : 'Off'}
                  </Text>
                </View>
              </View>
            </View>
          </>
        )}

        {detail && (
          <View style={styles.visibilityCard}>
            <View style={styles.visibilityIcon}>
              <Feather name="eye" size={18} color="#5B9BF1" />
            </View>
            <View style={styles.fieldContent}>
              <Text style={styles.visibilityTitle}>Who can see this</Text>
              <Text style={styles.visibilityValue}>{visibility.label}</Text>
              <Text style={styles.visibilityDescription}>{visibility.description}</Text>
            </View>
          </View>
        )}
      </ScrollView>

      {canManage && (
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.deleteBtn, canEditType && styles.actionHalf]}
              onPress={handleDelete}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Delete document"
            >
              <Feather name="trash-2" size={17} color="#EF4444" style={styles.btnIcon} />
              <Text style={styles.deleteBtnText}>Delete</Text>
            </TouchableOpacity>
            {canEditType && (
              <TouchableOpacity
                style={[styles.editBtn, styles.actionHalf]}
                onPress={openEditor}
                disabled={!detail}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Edit document"
              >
                <Feather name="edit-2" size={16} color="#FFFFFF" style={styles.btnIcon} />
                <Text style={styles.editBtnText}>Edit</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {previewImage && (
        <View style={styles.previewOverlay}>
          <View style={[styles.previewHeader, { paddingTop: insets.top + 8 }]}>
            <TouchableOpacity
              style={styles.circleBtn}
              onPress={() => setPreviewImage(null)}
              accessibilityRole="button"
              accessibilityLabel="Close preview"
            >
              <Feather name="x" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.previewTitle} numberOfLines={1}>
              {previewImage.title}
            </Text>
            <View style={styles.headerSpacer} />
          </View>
          <View style={styles.previewImageWrap}>
            <Image source={{ uri: previewImage.url }} style={styles.previewFullImage} resizeMode="contain" />
          </View>
        </View>
      )}

      <VaultDialog dialog={dialog} onClose={() => setDialog(INITIAL_VAULT_DIALOG_STATE)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B1A2F' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#233348',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: { width: 44, height: 44 },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    marginHorizontal: 10,
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  content: { paddingHorizontal: 20, paddingTop: 4 },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F2238',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 16,
  },
  summaryIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(91,155,241,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  summaryInfo: { flex: 1 },
  summaryTitle: { color: '#FFFFFF', fontSize: 17, fontFamily: 'Roboto-SemiBold' },
  summarySubtitle: { color: '#8E9BAE', fontSize: 13, marginTop: 3 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 12,
  },
  statusText: { fontSize: 13, fontFamily: 'Roboto-Medium', marginLeft: 6 },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F2238',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
    marginTop: 12,
  },
  docThumbnail: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#1E324A',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  docThumbImage: { width: 56, height: 56, borderRadius: 10, marginRight: 12, backgroundColor: '#1E324A' },
  docInfo: { flex: 1 },
  docTitle: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Roboto-SemiBold' },
  docSubtitle: { color: '#8E9BAE', fontSize: 12.5, marginTop: 2 },
  sectionLabel: {
    color: '#8E9BAE',
    fontSize: 12,
    fontFamily: 'Roboto-Bold',
    letterSpacing: 1.2,
    marginTop: 22,
    marginBottom: 10,
  },
  card: {
    backgroundColor: '#0B1E36',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 16 },
  fieldIcon: { width: 28, alignItems: 'center', marginRight: 12 },
  fieldContent: { flex: 1 },
  fieldLabel: { color: '#8E9BAE', fontSize: 12.5, marginBottom: 2 },
  fieldValue: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Roboto-SemiBold' },
  divider: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  skeletonWrap: { paddingVertical: 6 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 16 },
  skeletonText: { flex: 1, marginLeft: 12 },
  skeletonGap: { marginTop: 6 },
  emptyText: { color: '#8E9BAE', fontSize: 13, padding: 16, textAlign: 'center' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(240,146,58,0.1)',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  errorText: { color: '#F0C9A0', fontSize: 13, marginLeft: 8, flex: 1 },
  visibilityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F1D30',
    borderWidth: 1,
    borderColor: '#1E324A',
    borderRadius: 18,
    padding: 16,
    marginTop: 18,
  },
  visibilityIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#5B9BF1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  visibilityTitle: { fontSize: 15, fontFamily: 'Roboto-Medium', color: '#FFFFFF' },
  visibilityValue: { fontSize: 14, color: '#F0913A', marginTop: 2 },
  visibilityDescription: { fontSize: 12.5, color: '#8E9BAE', marginTop: 2 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: '#0B1A2F',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  deleteBtn: {
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.5)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: { color: '#EF4444', fontSize: 15, fontFamily: 'Roboto-SemiBold' },
  actionRow: { flexDirection: 'row', gap: 12 },
  actionHalf: { flex: 1 },
  btnIcon: { marginRight: 8 },
  editBtn: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F0913A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtnText: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Roboto-SemiBold' },
  previewOverlay: { ...StyleSheet.absoluteFill, backgroundColor: '#000000' },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  previewTitle: { flex: 1, color: '#FFFFFF', fontSize: 16, fontFamily: 'Roboto-SemiBold', textAlign: 'center' },
  previewImageWrap: { flex: 1, padding: 12 },
  previewFullImage: { width: '100%', height: '100%' },
});

export default VaultDocumentDetailScreen;
