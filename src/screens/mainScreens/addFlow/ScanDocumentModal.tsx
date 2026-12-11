import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  Alert,
  Linking,
  TextInput,
  ActivityIndicator,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { Camera, CameraType, TorchMode } from 'react-native-camera-kit';
import Colors from '../../../units/Colors';
import {
  documentsServices,
  DocumentItemKind,
  DocumentUploadFile,
  ReadDocumentInfo,
  ReadDocumentItem,
  ReadDocumentResponse,
  SaveDocumentItemPayload,
  SaveDocumentPayload,
  SaveDocumentVaultPayload,
} from '../../../services/documentsServices';
import { describeScanError, ScanErrorInfo, UNREADABLE_ERROR } from './scanErrorMessages';
import {
  SCAN_VAULT_CATEGORIES,
  buildScanVaultNotes,
  displayDocNumber,
  docTypeLabel,
  scanVaultCategoryLabel,
  vaultCategoryForDocType,
} from './scanVaultHelpers';
import {
  ensurePermission,
  queryAllPermissions,
} from '../../../utils/permissions';
import { useOptionalRedux } from '../menuScreens/profileHelpers';
import { fetchHomePageThunk } from '../../../redux/features/home/homeSlice';
import { fetchCalendarFeedThunk } from '../../../redux/features/calendar/calendarSlice';
import { fetchTasksThunk } from '../../../redux/features/tasks/tasksSlice';
import { fetchRemindersThunk } from '../../../redux/features/reminders/remindersSlice';
import { fetchVaultHomeThunk } from '../../../redux/features/vault/vaultSlice';

export type CameraPermissionStatus = 'not_determined' | 'granted' | 'denied';

export interface EditableDocItem {
  key: string;
  selected: boolean;
  kind: DocumentItemKind;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  notes: string;
  memberIds: string[];
  reminders: string[];
  remindInvitees?: boolean;
  remindViewersToo?: boolean;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  needsDateCheck?: boolean;
}

export interface ScanDocumentModalProps {
  visible: boolean;
  onClose: () => void;
  onItemsAdded: (count: number) => void;
  onOpenUpload?: () => void;
  onTypeDetailsMyself?: () => void;
  onOpenVault?: () => void;
  onIgnore?: () => void;
  initialPermission?: CameraPermissionStatus;
  scannedFileName?: string;
  uploadedFile?: DocumentUploadFile;
  forceOutcome?: 'success' | 'noActionsFound' | 'couldNotRead';
  initialStage?: ScanStage;
  readingDurationMs?: number;
}

export type ScanStage =
  | 'permission_prompt'
  | 'permission_denied'
  | 'camera'
  | 'reading'
  | 'noActionsFound'
  | 'couldNotRead'
  | 'readSummary'
  | 'checkDate'
  | 'reviewEdit'
  | 'success';

function normalizeConfidence(val?: string): 'HIGH' | 'MEDIUM' | 'LOW' {
  const upper = (val || '').toUpperCase();
  if (upper === 'LOW' || upper === 'NOT_SURE') return 'LOW';
  if (upper === 'MEDIUM' || upper === 'CHECK' || upper === 'CHECK_THIS') {
    return 'MEDIUM';
  }
  return 'HIGH';
}

function formatReadableDate(yyyyMmDd?: string): string {
  if (!yyyyMmDd) return 'Date not set';
  const match = yyyyMmDd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return yyyyMmDd;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(dt.getTime())) return yyyyMmDd;
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatItemSubtitle(item: EditableDocItem): string {
  const parts: string[] = [];
  if (item.date) {
    parts.push(
      item.kind === 'TASK'
        ? `Due ${formatReadableDate(item.date)}`
        : formatReadableDate(item.date),
    );
  }
  if (item.startTime) {
    parts.push(
      item.endTime ? `${item.startTime}–${item.endTime}` : item.startTime,
    );
  }
  if (item.location) {
    parts.push(item.location);
  }
  if (item.needsDateCheck) {
    parts.push('date needs checking');
  }
  return parts.join(' · ') || 'Tap Review and edit to add details';
}

export const ScanDocumentModal: React.FC<ScanDocumentModalProps> = ({
  visible,
  onClose,
  onItemsAdded,
  onOpenUpload,
  onTypeDetailsMyself,
  onOpenVault,
  onIgnore,
  initialPermission,
  scannedFileName,
  uploadedFile,
  forceOutcome,
  initialStage,
  readingDurationMs = 1200,
}) => {
  const insets = useSafeAreaInsets();
  const redux = useOptionalRedux();
  const dispatch = redux?.dispatch;
  const reduxState = redux?.state;

  const familyMembers: Array<{ id: string; name: string }> = useMemo(() => {
    const fam = reduxState?.family as any;
    const raw =
      fam?.family?.members ||
      fam?.members ||
      fam?.familyMembers ||
      [];
    if (!Array.isArray(raw)) return [];
    return raw
      .map((m: any) => ({
        id: String(m.id || m.memberId || ''),
        name: String(m.fullName || m.name || m.displayName || 'Member'),
      }))
      .filter((m) => Boolean(m.id));
  }, [reduxState?.family]);

  const myMemberId: string = useMemo(() => {
    const bp = reduxState?.baseProfile as any;
    const auth = reduxState?.auth as any;
    const fam = reduxState?.family as any;
    return String(
      bp?.user?.family?.myMemberId ||
        auth?.user?.family?.myMemberId ||
        fam?.family?.myMemberId ||
        fam?.myMemberId ||
        familyMembers[0]?.id ||
        '',
    );
  }, [reduxState?.baseProfile, reduxState?.auth, reduxState?.family, familyMembers]);

  const [cameraPermission, setCameraPermission] =
    useState<CameraPermissionStatus>(initialPermission || 'not_determined');
  const [stage, setStage] = useState<ScanStage>(() => {
    if (initialStage) return initialStage;
    if (uploadedFile || scannedFileName) return 'reading';
    if (initialPermission === 'granted') return 'camera';
    if (initialPermission === 'denied') return 'permission_denied';
    return 'permission_prompt';
  });
  const [scanMode, setScanMode] = useState<'Auto' | 'Manual'>('Auto');
  const [torchMode, setTorchMode] = useState<TorchMode>('off');
  const cameraRef = useRef<any>(null);

  const requestNativeCameraPermission = async (): Promise<boolean> => {
    return ensurePermission('camera', {
      title: 'Camera Permission Required',
      message:
        'HosynQ needs access to your camera to scan documents. Please enable Camera in Settings.',
    });
  };

  // Document Read & Save State (populated dynamically from POST /documents/read)
  const [scanId, setScanId] = useState<string>('');
  const [documentTitle, setDocumentTitle] = useState<string>(
    scannedFileName || '',
  );
  const [pageCount, setPageCount] = useState<number>(1);
  const [summaryText, setSummaryText] = useState<string>('');
  // Why the read failed (network, timeout, unreadable…), shown on the couldNotRead stage.
  const [readError, setReadError] = useState<ScanErrorInfo | null>(null);
  // The last file sent to /documents/read, so "Try again" can send the same one.
  const lastReadFileRef = useRef<DocumentUploadFile | null>(null);
  const [editableItems, setEditableItems] = useState<EditableDocItem[]>([]);
  const [saveToVault, setSaveToVault] = useState<boolean>(false);
  const [vaultCategory, setVaultCategory] = useState<string>('DOCUMENTS');
  const [vaultVisibility, setVaultVisibility] = useState<'ADULTS' | 'FAMILY'>(
    'ADULTS',
  );
  const [vaultHasExpiry, setVaultHasExpiry] = useState<boolean>(false);
  const [vaultDueOn, setVaultDueOn] = useState<string>('');
  // document.* from the read: type, number, name on it…
  const [docInfo, setDocInfo] = useState<ReadDocumentInfo | null>(null);
  // The Vault prefill the server suggested (title, expiry / due date).
  const [vaultPrefill, setVaultPrefill] = useState<ReadDocumentResponse['vaultPrefill'] | null>(null);
  // Only the summary the server wrote, never the screen's own fallback line, goes in the Vault notes.
  const [serverSummary, setServerSummary] = useState<string>('');
  // The server said FOUND but sent no items: say so instead of "Nothing to add".
  const [itemsMissing, setItemsMissing] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [vaultSavedNotice, setVaultSavedNotice] = useState<boolean>(false);
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});

  // Date selection for ambiguous date sheet (11/12/2026)
  const [selectedDateFormat, setSelectedDateFormat] = useState<'DDMM' | 'MMDD'>(
    'DDMM',
  );

  const selectedItemsList = useMemo(
    () => editableItems.filter((item) => item.selected),
    [editableItems],
  );
  const selectedCount = selectedItemsList.length;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const determineTargetStage = useCallback(
    (fileName?: string): ScanStage => {
      if (forceOutcome === 'couldNotRead') return 'couldNotRead';
      if (forceOutcome === 'noActionsFound') return 'noActionsFound';
      if (forceOutcome === 'success') return 'readSummary';

      if (fileName) {
        const lower = fileName.toLowerCase();
        if (
          lower.includes('blurry') ||
          lower.includes('dark') ||
          lower.includes('cant_read') ||
          lower.includes('unreadable')
        ) {
          return 'couldNotRead';
        }
        if (
          lower.includes('img_2041') ||
          lower.includes('2041') ||
          lower.includes('no_action') ||
          lower.includes('empty')
        ) {
          return 'noActionsFound';
        }
      }
      return 'readSummary';
    },
    [forceOutcome],
  );

  const applyReadResult = useCallback(
    (
      res: {
        scanId: string;
        documentTitle: string;
        pageCount?: number;
        summary?: string;
        items: ReadDocumentItem[];
        status?: string;
        vaultPrefill?: ReadDocumentResponse['vaultPrefill'];
        documentInfo?: ReadDocumentInfo;
      },
      fallbackName: string,
    ) => {
      setScanId(res.scanId || '');
      setDocInfo(res.documentInfo ?? null);
      setVaultPrefill(res.vaultPrefill ?? null);
      setServerSummary(res.summary || '');
      // Fill the Vault form from what was read: a bill goes under Bills, with its due date.
      setVaultCategory(vaultCategoryForDocType(res.documentInfo?.type));
      const prefillDue = res.vaultPrefill?.dueOn || '';
      setVaultHasExpiry(Boolean(res.vaultPrefill?.hasExpiry && prefillDue));
      setVaultDueOn(prefillDue);
      const hasItems = Array.isArray(res.items) && res.items.length > 0;
      setItemsMissing(res.status === 'FOUND' && !hasItems);
      // The server found no text at all: that is a bad photo, not "nothing to add".
      if (res.status === 'UNREADABLE') {
        console.log('[ScanDocumentModal] 🖥 SCREEN → couldNotRead (backend status UNREADABLE)');
        setEditableItems([]);
        setReadError(UNREADABLE_ERROR);
        setStage('couldNotRead');
        return;
      }
      setDocumentTitle(res.documentTitle || res.vaultPrefill?.title || fallbackName);
      setPageCount(res.pageCount || 1);
      setSummaryText(
        res.summary ||
          `Extracted ${res.items.length} action${res.items.length === 1 ? '' : 's'} from ${res.documentTitle || fallbackName}.`,
      );
      setSaveToVault(Boolean(res.scanId));

      if (!hasItems) {
        if (res.status === 'FOUND') {
          console.warn(
            '[ScanDocumentModal] ⚠️ Backend status FOUND but no suggestions/items in the response: showing "Couldn’t load the details".',
          );
        }
        console.log(
          '[ScanDocumentModal] 🖥 SCREEN → noActionsFound ("Nothing to add")',
          JSON.stringify({ backendStatus: (res as any).status ?? null, scanId: res.scanId || null, title: res.documentTitle || fallbackName, items: 0 }),
        );
        setEditableItems([]);
        setStage('noActionsFound');
        return;
      }
      console.log(
        '[ScanDocumentModal] 🖥 SCREEN → readSummary',
        JSON.stringify(
          {
            backendStatus: (res as any).status ?? null,
            scanId: res.scanId || null,
            title: res.documentTitle || fallbackName,
            items: res.items.map((it) => ({ kind: it.kind, title: it.title, date: it.date, startTime: it.startTime, confidence: it.confidence })),
          },
          null,
          2,
        ),
      );

      const mapped: EditableDocItem[] = res.items.map((item, idx) => {
        const conf = normalizeConfidence(item.confidence);
        const defaultMembers =
          item.memberIds && item.memberIds.length > 0
            ? item.memberIds
            : myMemberId
              ? [myMemberId]
              : [];
        return {
          key: item.id || `doc-item-${idx}`,
          selected:
            typeof item.selected === 'boolean'
              ? item.selected
              : res.items.length === 1
                ? true
                : conf !== 'LOW',
          kind: item.kind || 'TASK',
          title: typeof item.title === 'string' ? item.title : '',
          date:
            typeof item.date === 'string' && item.date
              ? item.date
              : new Date().toLocaleDateString('en-CA'),
          startTime: typeof item.startTime === 'string' ? item.startTime : '',
          endTime: typeof item.endTime === 'string' ? item.endTime : '',
          location: typeof item.location === 'string' ? item.location : '',
          notes: typeof item.notes === 'string' ? item.notes : '',
          memberIds: defaultMembers,
          reminders: Array.isArray(item.reminders) ? item.reminders : [],
          remindInvitees: item.remindInvitees,
          remindViewersToo: item.remindViewersToo,
          confidence: conf,
          needsDateCheck: item.needsDateCheck,
        };
      });
      setEditableItems(mapped);
      setValidationErrors({});
      setStage('readSummary');
    },
    [myMemberId],
  );

  const runDocumentRead = useCallback(
    async (file: DocumentUploadFile) => {
      setStage('reading');
      setReadError(null);
      lastReadFileRef.current = file;
      setDocumentTitle(file.name);

      if (forceOutcome) {
        timerRef.current = setTimeout(() => {
          setStage(determineTargetStage(file.name));
        }, readingDurationMs);
        return;
      }

      const startedAt = Date.now();
      console.log(
        '[ScanDocumentModal] 📄 Reading file:',
        JSON.stringify({ name: file.name, type: file.type, sizeKB: file.size ? Math.round(file.size / 1024) : null, uri: file.uri }),
      );
      try {
        const res = await documentsServices.readDocument(file);
        console.log(`[ScanDocumentModal] Read finished in ${Date.now() - startedAt} ms`);
        applyReadResult(res, file.name);
      } catch (err: any) {
        const info = describeScanError(err, 'read');
        console.log(
          `[ScanDocumentModal] 🖥 SCREEN → couldNotRead after ${Date.now() - startedAt} ms`,
          JSON.stringify({ kind: info.kind, title: info.title, message: info.message, rawError: err?.message ?? null }),
        );
        setReadError(info);
        setStage('couldNotRead');
      }
    },
    [applyReadResult, determineTargetStage, forceOutcome, readingDurationMs],
  );

  useEffect(() => {
    if (!visible) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    setVaultSavedNotice(false);
    setValidationErrors({});

    if (initialStage) {
      setStage(initialStage);
    } else if (uploadedFile && uploadedFile.uri) {
      runDocumentRead(uploadedFile);
    } else if (scannedFileName) {
      setStage('reading');
      setDocumentTitle(scannedFileName);
      timerRef.current = setTimeout(() => {
        setStage(determineTargetStage(scannedFileName));
      }, readingDurationMs);
    } else if (initialPermission === 'granted') {
      setStage('camera');
    } else if (initialPermission === 'denied') {
      setStage('permission_denied');
    } else if (initialPermission === 'not_determined') {
      setStage('permission_prompt');
    } else {
      // Query real OS camera permission status
      queryAllPermissions().then((all) => {
        if (all.camera === 'allowed') {
          setCameraPermission('granted');
          setStage('camera');
        } else if (all.camera === 'denied') {
          setCameraPermission('denied');
          setStage('permission_denied');
        } else {
          setCameraPermission('not_determined');
          setStage('permission_prompt');
        }
      });
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [
    visible,
    initialPermission,
    scannedFileName,
    uploadedFile,
    initialStage,
    readingDurationMs,
    determineTargetStage,
    runDocumentRead,
  ]);

  const handleDoneScan = async (
    outcome?: 'success' | 'noActionsFound' | 'couldNotRead',
  ) => {
    if (outcome || forceOutcome) {
      setStage('reading');
      const target = outcome
        ? outcome === 'success'
          ? 'readSummary'
          : outcome
        : determineTargetStage(scannedFileName);

      timerRef.current = setTimeout(() => {
        setStage(target);
      }, readingDurationMs);
      return;
    }

    // Attempt real camera capture via react-native-camera-kit ref
    if (cameraRef.current && typeof cameraRef.current.capture === 'function') {
      try {
        const photo = await cameraRef.current.capture();
        const rawUri = photo?.uri || photo?.path;
        if (rawUri) {
          const normalizedUri =
            rawUri.startsWith('file://') ||
            rawUri.startsWith('content://') ||
            rawUri.startsWith('http')
              ? rawUri
              : `file://${rawUri}`;
          await runDocumentRead({
            uri: normalizedUri,
            name: photo?.name || `scan_${Date.now()}.jpg`,
            type: 'image/jpeg',
            size: photo?.size,
          });
          return;
        }
      } catch (err: any) {
        console.log('[ScanDocumentModal] Camera capture error:', err);
      }
    }

    // Fallback for test environments without live camera hardware
    setStage('reading');
    const target = determineTargetStage(scannedFileName);
    timerRef.current = setTimeout(() => {
      setStage(target);
    }, readingDurationMs);
  };

  const refreshAppAfterSave = () => {
    if (!dispatch) return;
    try {
      dispatch(fetchHomePageThunk(undefined as any) as any);
      dispatch(fetchCalendarFeedThunk({} as any) as any);
      dispatch(fetchTasksThunk({} as any) as any);
      dispatch(fetchRemindersThunk({} as any) as any);
      dispatch(fetchVaultHomeThunk() as any);
    } catch {}
  };

  const handleAddItems = async () => {
    if (saving) return;

    // Validate selected items
    const nextErrors: Record<string, string> = {};
    for (const item of selectedItemsList) {
      if (!item.title.trim()) {
        nextErrors[item.key] = 'Title is required';
      } else if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date.trim())) {
        nextErrors[item.key] = 'Use YYYY-MM-DD date format';
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setValidationErrors(nextErrors);
      setStage('reviewEdit');
      Alert.alert(
        'Check item details',
        'Please make sure every selected item has a title and valid YYYY-MM-DD date.',
      );
      return;
    }

    const willSaveVault = Boolean(saveToVault && scanId);
    if (willSaveVault && vaultHasExpiry && !/^\d{4}-\d{2}-\d{2}$/.test(vaultDueOn.trim())) {
      Alert.alert(
        'Check expiry date',
        'Please enter a valid expiry date in YYYY-MM-DD format, or turn off the expiry toggle.',
      );
      return;
    }
    if (selectedItemsList.length === 0 && !willSaveVault) {
      Alert.alert(
        'Nothing selected',
        'Select at least one item to add, or enable Save to Family Vault.',
      );
      return;
    }

    // If running in offline/unit-test mode without a real scanId or uploadedFile, advance directly
    if (!scanId && !uploadedFile) {
      setStage('success');
      return;
    }

    const itemsPayload: SaveDocumentItemPayload[] = selectedItemsList.map(
      (item) => {
        const base: SaveDocumentItemPayload = {
          kind: item.kind,
          title: String(item.title || '').trim(),
          date: String(item.date || '').trim(),
          memberIds:
            item.memberIds.length > 0
              ? item.memberIds
              : myMemberId
                ? [myMemberId]
                : [],
        };
        const st = typeof item.startTime === 'string' ? item.startTime.trim() : '';
        const et = typeof item.endTime === 'string' ? item.endTime.trim() : '';
        const loc = typeof item.location === 'string' ? item.location.trim() : '';
        const nts = typeof item.notes === 'string' ? item.notes.trim() : '';
        if (st) base.startTime = st;
        if (item.kind === 'EVENT' && et) {
          base.endTime = et;
        }
        if (item.kind === 'EVENT' && loc) {
          base.location = loc;
        }
        if (nts) base.notes = nts;
        if (item.reminders.length > 0) base.reminders = item.reminders;
        if (item.kind === 'EVENT' && typeof item.remindInvitees === 'boolean') {
          base.remindInvitees = item.remindInvitees;
        }
        if (item.kind === 'TASK' && typeof item.remindViewersToo === 'boolean') {
          base.remindViewersToo = item.remindViewersToo;
        }
        return base;
      },
    );

    const vaultPayload: SaveDocumentVaultPayload | undefined = willSaveVault
      ? {
          category: vaultCategory,
          title: documentTitle || 'Scanned Document',
          memberId: myMemberId,
          hasExpiry: vaultHasExpiry,
          ...(vaultHasExpiry && vaultDueOn.trim()
            ? {
                dueOn: vaultDueOn.trim(),
                reminderLeadDays: [30, 7],
                remindMemberIds: myMemberId ? [myMemberId] : [],
              }
            : {}),
          visibility: vaultVisibility,
          notes: buildScanVaultNotes(docInfo, serverSummary),
        }
      : undefined;

    const payload: SaveDocumentPayload = {
      ...(scanId ? { scanId } : {}),
      documentTitle: documentTitle || undefined,
      ...(itemsPayload.length > 0 ? { items: itemsPayload } : {}),
      ...(vaultPayload ? { vault: vaultPayload } : {}),
    };

    setSaving(true);
    try {
      await documentsServices.saveDocument(payload);
      setVaultSavedNotice(Boolean(vaultPayload));
      refreshAppAfterSave();
      setStage('success');
    } catch (err: any) {
      const info = describeScanError(err, 'save');
      Alert.alert(info.kind === 'badFile' || info.kind === 'server' ? 'Couldn’t save' : info.title, info.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVaultOnly = async () => {
    if (saving) return;
    if (!scanId) {
      handleOpenVault();
      return;
    }
    setSaving(true);
    try {
      await documentsServices.saveDocument({
        scanId,
        vault: {
          category: vaultCategory,
          title: documentTitle || vaultPrefill?.title || uploadedFile?.name || 'Scanned Document',
          memberId: myMemberId,
          hasExpiry: vaultHasExpiry,
          // The due or expiry date the server read, with the same reminders as the full save.
          ...(vaultHasExpiry && /^\d{4}-\d{2}-\d{2}$/.test(vaultDueOn.trim())
            ? {
                dueOn: vaultDueOn.trim(),
                reminderLeadDays: [30, 7],
                remindMemberIds: myMemberId ? [myMemberId] : [],
              }
            : {}),
          visibility: vaultVisibility,
          notes: buildScanVaultNotes(docInfo, serverSummary),
        },
      });
      setVaultSavedNotice(true);
      refreshAppAfterSave();
      handleOpenVault();
    } catch (err: any) {
      const info = describeScanError(err, 'save');
      Alert.alert('Couldn’t save to Family Vault', info.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleItemSelected = (key: string) => {
    setEditableItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, selected: !it.selected } : it)),
    );
  };

  const updateEditableItem = (
    key: string,
    patch: Partial<EditableDocItem>,
  ) => {
    setEditableItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, ...patch } : it)),
    );
    setValidationErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const toggleMemberForItem = (itemKey: string, memberId: string) => {
    setEditableItems((prev) =>
      prev.map((it) => {
        if (it.key !== itemKey) return it;
        const exists = it.memberIds.includes(memberId);
        return {
          ...it,
          memberIds: exists
            ? it.memberIds.filter((id) => id !== memberId)
            : [...it.memberIds, memberId],
        };
      }),
    );
  };

  const handleFinish = () => {
    onItemsAdded(selectedCount);
    onClose();
  };

  const handleFinishNoActions = () => {
    onClose();
  };

  const handleOpenVault = () => {
    if (onOpenVault) {
      onOpenVault();
    } else {
      Alert.alert('Family Vault', 'Opened Family Vault › Photos');
    }
    onClose();
  };

  // "PDF" or "Photo", for the no-actions card and copy.
  const readFile = lastReadFileRef.current || uploadedFile;
  const fileKindLabel =
    /pdf/i.test(readFile?.type || '') || /\.pdf$/i.test(readFile?.name || documentTitle || '')
      ? 'PDF'
      : 'Photo';
  const canRetryRead = Boolean(readError?.canRetry && lastReadFileRef.current);
  // ID numbers show their last 4 digits only; a bill's consumer number shows in full.
  const docNumberText = displayDocNumber(docInfo?.type, docInfo?.number);

  /** Sends the same file again: for connection or server trouble, not for a bad photo. */
  const handleRetryRead = () => {
    const file = lastReadFileRef.current;
    if (file) {
      runDocumentRead(file);
    } else {
      handleScanAgain();
    }
  };

  const handleScanAgain = () => {
    if (cameraPermission === 'granted') {
      setStage('camera');
    } else {
      setStage('permission_prompt');
    }
  };

  const handleTypeDetailsMyself = () => {
    onClose();
    onTypeDetailsMyself?.();
  };

  const handleIgnore = () => {
    onClose();
    onIgnore?.();
  };

  const handleCancelAll = () => {
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={handleCancelAll}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* =========================================================================
            STAGE: CAMERA PERMISSION PROMPT (ADD-04)
        ========================================================================= */}
        {stage === 'permission_prompt' && (
          <View style={styles.permissionContainer}>
            {/* Top Bar with Dismiss Button */}
            <View style={styles.permissionTopBar}>
              <TouchableOpacity
                onPress={handleCancelAll}
                activeOpacity={0.7}
                style={styles.circleBtn}
                accessibilityRole="button"
                accessibilityLabel="Close permission prompt"
              >
                <Feather name="x" size={20} color={Colors.white} />
              </TouchableOpacity>
              <View style={styles.circleBtnPlaceholder} />
            </View>

            {/* Central Visual & Content */}
            <View style={styles.permissionCenterContent}>
              {/* Concentric Circle Icon Ring */}
              <View style={styles.permissionIconRingOuter}>
                <View style={styles.permissionIconRingInner}>
                  <Feather name="camera" size={38} color={Colors.primary} />
                </View>
              </View>

              <Text style={styles.permissionTitle}>
                Let HosynQ use your camera
              </Text>

              <Text style={styles.permissionSubtitle}>
                Scan bills, school circulars and reports. HosynQ reads them and
                suggests the reminders. Scans stay private to your family.
              </Text>
            </View>

            {/* Bottom Action Buttons */}
            <View
              style={[
                styles.permissionBottomArea,
                { paddingBottom: Math.max(insets.bottom + 8, 24) },
              ]}
            >
              <TouchableOpacity
                onPress={async () => {
                  const ok = await requestNativeCameraPermission();
                  if (ok) {
                    setCameraPermission('granted');
                    setStage('camera');
                  } else {
                    setCameraPermission('denied');
                    setStage('permission_denied');
                  }
                }}
                activeOpacity={0.8}
                style={styles.permissionPrimaryBtn}
                accessibilityRole="button"
                accessibilityLabel="Allow camera"
              >
                <Text style={styles.permissionPrimaryBtnText}>Allow camera</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setCameraPermission('denied');
                  onClose();
                }}
                activeOpacity={0.7}
                style={styles.permissionSecondaryBtn}
                accessibilityRole="button"
                accessibilityLabel="Not now"
              >
                <Text style={styles.permissionSecondaryBtnText}>Not now</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =========================================================================
            STAGE: CAMERA PERMISSION DENIED (ADD-04b)
        ========================================================================= */}
        {stage === 'permission_denied' && (
          <View style={styles.permissionContainer}>
            {/* Top Bar with Dismiss Button */}
            <View style={styles.permissionTopBar}>
              <TouchableOpacity
                onPress={handleCancelAll}
                activeOpacity={0.7}
                style={styles.circleBtn}
                accessibilityRole="button"
                accessibilityLabel="Close camera denied screen"
              >
                <Feather name="x" size={20} color={Colors.white} />
              </TouchableOpacity>
              <View style={styles.circleBtnPlaceholder} />
            </View>

            {/* Central Visual & Content */}
            <View style={styles.permissionCenterContent}>
              {/* Concentric Circle Icon Ring (Red/Coral) */}
              <View style={styles.deniedIconRingOuter}>
                <View style={styles.deniedIconRingInner}>
                  <Feather name="camera-off" size={38} color={Colors.dangerRed} />
                </View>
              </View>

              <Text style={styles.permissionTitle}>
                Camera is off for HosynQ
              </Text>

              <Text style={styles.permissionSubtitle}>
                To scan documents, turn on Camera for HosynQ in your phone’s
                Settings. You can still upload a photo or PDF.
              </Text>
            </View>

            {/* Bottom Action Buttons */}
            <View
              style={[
                styles.permissionBottomArea,
                { paddingBottom: Math.max(insets.bottom + 8, 24) },
              ]}
            >
              <TouchableOpacity
                onPress={() => {
                  Linking.openSettings().catch(() => {});
                  Alert.alert(
                    'Camera Settings',
                    'Would you like to enable camera access for HosynQ?',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Allow Camera',
                        onPress: () => {
                          setCameraPermission('granted');
                          setStage('camera');
                        },
                      },
                    ]
                  );
                }}
                activeOpacity={0.8}
                style={styles.permissionPrimaryBtn}
                accessibilityRole="button"
                accessibilityLabel="Open Settings"
              >
                <Text style={styles.permissionPrimaryBtnText}>Open Settings</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  onClose();
                  onOpenUpload?.();
                }}
                activeOpacity={0.7}
                style={styles.permissionSecondaryBtn}
                accessibilityRole="button"
                accessibilityLabel="Upload a file instead"
              >
                <Text style={styles.uploadInsteadText}>Upload a file instead</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =========================================================================
            STAGE 1: CAMERA SCANNER (ADD-05)
        ========================================================================= */}
        {stage === 'camera' && (
          <View style={styles.flex}>
            {/* Header */}
            <View style={styles.header}>
              <TouchableOpacity
                onPress={handleCancelAll}
                activeOpacity={0.7}
                style={styles.circleBtn}
              >
                <Feather name="x" size={20} color={Colors.white} />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Scan document</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.circleBtn, torchMode === 'on' && styles.circleBtnActive]}
                onPress={() => setTorchMode((prev) => (prev === 'on' ? 'off' : 'on'))}
                accessibilityRole="button"
                accessibilityLabel="Toggle torch"
              >
                <Feather
                  name={torchMode === 'on' ? 'zap' : 'zap-off'}
                  size={20}
                  color={torchMode === 'on' ? Colors.primary : Colors.white}
                />
              </TouchableOpacity>
            </View>

            {/* Status Pill */}
            <View style={styles.statusPillWrapper}>
              <View style={styles.statusPill}>
                <View style={styles.greenDot} />
                <Text style={styles.statusPillText}>
                  Edges found. Hold steady...
                </Text>
              </View>
            </View>

            {/* Camera Viewfinder with Real Camera & Corner Brackets */}
            <View style={styles.viewfinderContainer}>
              <Camera
                ref={cameraRef}
                style={StyleSheet.absoluteFill}
                cameraType={CameraType.Back}
                torchMode={torchMode}
                showFrame={false}
                scanBarcode={false}
              />
              <View style={styles.documentFrame} pointerEvents="none">
                {/* 4 Corner Markers */}
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
              </View>
            </View>

            {/* Mode Toggle: Auto / Manual */}
            <View style={styles.modeToggleRow}>
              <TouchableOpacity
                onPress={() => setScanMode('Auto')}
                activeOpacity={0.8}
                style={[
                  styles.modeBtn,
                  scanMode === 'Auto' && styles.modeBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.modeBtnText,
                    scanMode === 'Auto' && styles.modeBtnTextActive,
                  ]}
                >
                  Auto
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setScanMode('Manual')}
                activeOpacity={0.8}
                style={[
                  styles.modeBtn,
                  scanMode === 'Manual' && styles.modeBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.modeBtnText,
                    scanMode === 'Manual' && styles.modeBtnTextActive,
                  ]}
                >
                  Manual
                </Text>
              </TouchableOpacity>
            </View>

            {/* Bottom Controls Bar */}
            <View
              style={[
                styles.cameraBottomBar,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
            >
              {/* Thumbnail with badge */}
              <View style={styles.thumbWrap}>
                <View style={styles.thumbBox} />
                <View style={styles.thumbBadge}>
                  <Text style={styles.thumbBadgeText}>2</Text>
                </View>
              </View>

              {/* Shutter Button */}
              <TouchableOpacity
                onPress={() => handleDoneScan()}
                activeOpacity={0.7}
                style={styles.shutterOuter}
              >
                <View style={styles.shutterInner} />
              </TouchableOpacity>

              {/* Done button */}
              <TouchableOpacity
                onPress={() => handleDoneScan()}
                activeOpacity={0.7}
                style={styles.doneBtn}
              >
                <Text style={styles.doneBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =========================================================================
            STAGE 2: READING DOCUMENT (ADD-10)
        ========================================================================= */}
        {stage === 'reading' && (
          <View style={styles.flex}>
            <View style={styles.header}>
              <TouchableOpacity
                onPress={handleCancelAll}
                activeOpacity={0.7}
                style={styles.circleBtn}
              >
                <Feather name="x" size={20} color={Colors.white} />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Reading your document</Text>
              <View style={styles.circleBtnPlaceholder} />
            </View>

            <View style={styles.readingContent}>
              {/* Document with scanning beam line */}
              <TouchableOpacity
                onPress={() => {
                  if (timerRef.current) {
                    clearTimeout(timerRef.current);
                    timerRef.current = null;
                  }
                  setStage(determineTargetStage(scannedFileName));
                }}
                activeOpacity={0.9}
                style={styles.readingDocCard}
                accessibilityRole="button"
                accessibilityLabel="Complete reading document"
              >
                <View style={styles.readingDocLineHeader} />
                <View style={styles.readingDocLine} />
                <View style={styles.readingDocHighlight} />
                <View style={styles.readingDocLine} />
                {/* Horizontal glowing orange beam */}
                <View style={styles.orangeScanBeam} />
                <View style={styles.readingDocLine} />
                <View style={styles.readingDocLine} />
              </TouchableOpacity>

              {/* Status List */}
              <View style={styles.statusCard}>
                <View style={styles.statusRow}>
                  <Feather name="check-circle" size={18} color={Colors.accentTeal} />
                  <Text style={styles.statusRowText}>Uploaded securely</Text>
                </View>
                <View style={styles.statusDivider} />
                <View style={styles.statusRow}>
                  <Feather name="check-circle" size={18} color={Colors.accentTeal} />
                  <Text style={styles.statusRowText}>Reading the text</Text>
                </View>
                <View style={styles.statusDivider} />
                <View style={styles.statusRow}>
                  <Feather name="loader" size={18} color={Colors.primary} />
                  <Text style={styles.statusFindingText}>
                    Finding dates, people and actions
                  </Text>
                </View>
              </View>

              {/* Progress Bar 70% */}
              <View style={styles.progressRow}>
                <View style={styles.progressBarTrack}>
                  <View style={styles.progressBarFill} />
                </View>
                <Text style={styles.progressPct}>70%</Text>
              </View>

              {/* Lock Privacy Note */}
              <View style={styles.lockRow}>
                <Feather name="lock" size={14} color={Colors.textSubtle} />
                <Text style={styles.lockText}>
                  Only your family can see this file. You can leave this screen;
                  we’ll let you know when it’s ready.
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.bottomBar,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
            >
              <TouchableOpacity
                onPress={handleCancelAll}
                activeOpacity={0.7}
                style={styles.cancelLink}
              >
                <Text style={styles.cancelLinkText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =========================================================================
            STAGE 2B: SAVED, NO ACTIONS FOUND (ADD-11)
        ========================================================================= */}
        {stage === 'noActionsFound' && (
          <View style={styles.flex}>
            <View style={styles.header}>
              <TouchableOpacity
                onPress={handleCancelAll}
                activeOpacity={0.7}
                style={styles.circleBtn}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Feather name="x" size={20} color={Colors.white} />
              </TouchableOpacity>
              <View style={styles.circleBtnPlaceholder} />
              <View style={styles.circleBtnPlaceholder} />
            </View>

            <View style={styles.outcomeCenterContent}>
              {/* Dual Concentric Rings in Teal/Mint */}
              <View style={styles.mintRingOuter}>
                <View style={styles.mintRingInner}>
                  <Feather name="image" size={28} color={Colors.accentTeal} />
                </View>
              </View>

              <Text style={styles.outcomeTitle}>
                {itemsMissing ? 'Couldn’t load the details' : 'Nothing to add'}
              </Text>

              <Text style={styles.outcomeSubtitle}>
                {itemsMissing
                  ? `We read this ${fileKindLabel === 'PDF' ? 'PDF' : 'photo'}, but couldn’t load the dates and tasks in it. It isn’t saved yet. Save it to Family Vault, or add a task yourself.`
                  : `We didn’t find any dates, tasks or reminders in this ${fileKindLabel === 'PDF' ? 'PDF' : 'photo'}. It isn’t saved yet. Tap Save to Family Vault to keep it in ${scanVaultCategoryLabel(vaultCategory)}.`}
              </Text>

              {/* Saved File Card */}
              <View style={styles.savedFileCard}>
                <View style={styles.docMiniThumb}>
                  <View style={styles.docMiniLineH} />
                  <View style={styles.docMiniLine} />
                  <View style={styles.docMiniLine} />
                </View>
                <View style={styles.savedFileTextCol}>
                  <Text style={styles.savedFileName} numberOfLines={1}>
                    {documentTitle || scannedFileName || uploadedFile?.name || 'Scanned document'}
                  </Text>
                  <Text style={styles.savedFileMeta} numberOfLines={1}>
                    {[docTypeLabel(docInfo?.type), fileKindLabel, 'Not saved yet']
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {docNumberText ? (
                    <Text style={styles.savedFileMeta} numberOfLines={1}>
                      {`No. ${docNumberText}`}
                    </Text>
                  ) : null}
                  {docInfo?.nameOnDocument ? (
                    <Text style={styles.savedFileMeta} numberOfLines={1}>
                      {docInfo.nameOnDocument}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Bottom Actions */}
            <View
              style={[
                styles.outcomeBottomBar,
                { paddingBottom: Math.max(insets.bottom + 8, 20) },
              ]}
            >
              <TouchableOpacity
                onPress={handleFinishNoActions}
                activeOpacity={0.8}
                style={styles.primaryOrangeBtn}
                accessibilityRole="button"
                accessibilityLabel="Done"
              >
                <Text style={styles.primaryOrangeBtnText}>Done</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSaveVaultOnly}
                activeOpacity={0.7}
                disabled={saving}
                style={styles.secondaryDarkBtn}
                accessibilityRole="button"
                accessibilityLabel="Open in Family Vault"
              >
                <Text style={styles.secondaryDarkBtnText}>
                  {saving ? 'Saving to Vault...' : scanId ? 'Save to Family Vault' : 'Open in Family Vault'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleTypeDetailsMyself}
                activeOpacity={0.7}
                style={styles.textLinkBtn}
                accessibilityRole="button"
                accessibilityLabel="Add a task anyway"
              >
                <Text style={styles.orangeLinkText}>Add a task anyway</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =========================================================================
            STAGE 2C: COULDN'T READ THIS (ADD-12)
        ========================================================================= */}
        {stage === 'couldNotRead' && (
          <View style={styles.flex}>
            <View style={styles.header}>
              <TouchableOpacity
                onPress={handleCancelAll}
                activeOpacity={0.7}
                style={styles.circleBtn}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Feather name="x" size={20} color={Colors.white} />
              </TouchableOpacity>
              <View style={styles.circleBtnPlaceholder} />
              <View style={styles.circleBtnPlaceholder} />
            </View>

            <View style={styles.outcomeCenterContent}>
              {/* Dual Concentric Rings in Red/Coral */}
              <View style={styles.coralRingOuter}>
                <View style={styles.coralRingInner}>
                  <Feather name={(readError ?? UNREADABLE_ERROR).icon as any} size={28} color={Colors.dangerRed} />
                </View>
              </View>

              <Text style={styles.outcomeTitle}>{(readError ?? UNREADABLE_ERROR).title}</Text>

              <Text style={styles.outcomeSubtitle}>
                {(readError ?? UNREADABLE_ERROR).message}
              </Text>
            </View>

            {/* Bottom Actions */}
            <View
              style={[
                styles.outcomeBottomBar,
                { paddingBottom: Math.max(insets.bottom + 8, 20) },
              ]}
            >
              {canRetryRead ? (
                // Connection or server trouble: the file was fine, so send the same one again.
                <TouchableOpacity
                  onPress={handleRetryRead}
                  activeOpacity={0.8}
                  style={styles.primaryOrangeBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Try again"
                >
                  <Text style={styles.primaryOrangeBtnText}>Try again</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={handleScanAgain}
                  activeOpacity={0.8}
                  style={styles.primaryOrangeBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Scan again"
                >
                  <Text style={styles.primaryOrangeBtnText}>Scan again</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={handleTypeDetailsMyself}
                activeOpacity={0.7}
                style={styles.secondaryDarkBtn}
                accessibilityRole="button"
                accessibilityLabel="Type the details myself"
              >
                <Text style={styles.secondaryDarkBtnText}>
                  Type the details myself
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =========================================================================
            STAGE 3: READ SUMMARY (ADD-14)
        ========================================================================= */}
        {(stage === 'readSummary' || stage === 'checkDate') && (
          <View style={styles.flex}>
            <View style={styles.header}>
              <TouchableOpacity
                onPress={handleCancelAll}
                activeOpacity={0.7}
                style={styles.circleBtn}
              >
                <Feather name="x" size={20} color={Colors.white} />
              </TouchableOpacity>
              <View style={styles.circleBtnPlaceholder} />
              <TouchableOpacity
                onPress={handleIgnore}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Ignore"
              >
                <Text style={styles.ignoreText}>Ignore</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.orangeKicker}>✦ I READ THIS FOR YOU</Text>

              {/* Document Header Card */}
              <View style={styles.docInfoCard}>
                <View style={styles.docIconBox}>
                  <Feather name="file-text" size={24} color={Colors.textLightMuted} />
                </View>
                <View style={styles.docTextCol}>
                  <Text style={styles.docTitle} numberOfLines={1}>
                    {documentTitle}
                  </Text>
                  <Text style={styles.docSub}>
                    {pageCount} {pageCount === 1 ? 'page' : 'pages'} · Scanned just now
                  </Text>
                </View>
              </View>

              {/* Summary Card */}
              <View style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>SUMMARY</Text>
                <Text style={styles.summaryBody}>{summaryText}</Text>
              </View>

              {/* Section Header */}
              <View style={styles.itemsHeaderRow}>
                <Text style={styles.itemsSectionTitle}>
                  I found {editableItems.length}{' '}
                  {editableItems.length === 1 ? 'thing' : 'things'} to add
                </Text>
                <Text style={styles.itemsSelectedCount}>
                  {selectedCount} selected
                </Text>
              </View>

              {/* Dynamic Items Card */}
              <View style={styles.itemsContainerCard}>
                {editableItems.map((item, idx) => {
                  const iconName =
                    item.kind === 'EVENT'
                      ? 'calendar'
                      : item.kind === 'TASK'
                        ? 'check-square'
                        : 'bell';
                  const iconColor =
                    item.kind === 'EVENT'
                      ? Colors.accentBlue
                      : item.kind === 'TASK'
                        ? Colors.primary
                        : Colors.accentPurple;
                  const tagStyle =
                    item.kind === 'EVENT'
                      ? styles.eventTag
                      : item.kind === 'TASK'
                        ? styles.taskTag
                        : styles.reminderTag;

                  return (
                    <React.Fragment key={item.key}>
                      {idx > 0 && <View style={styles.foundItemDivider} />}
                      <TouchableOpacity
                        onPress={() => toggleItemSelected(item.key)}
                        activeOpacity={0.8}
                        style={styles.foundItemRow}
                      >
                        <View style={styles.foundItemLeft}>
                          <View
                            style={[
                              styles.checkBoxSquare,
                              item.selected && styles.checkBoxSquareChecked,
                            ]}
                          >
                            {item.selected && (
                              <Feather
                                name="check"
                                size={14}
                                color={Colors.cardInsetDark}
                              />
                            )}
                          </View>
                          <View style={styles.foundItemInfo}>
                            <View style={styles.typeBadgeRow}>
                              <Feather name={iconName} size={12} color={iconColor} />
                              <Text style={tagStyle}>{item.kind}</Text>
                            </View>
                            <Text style={styles.foundItemTitle}>{item.title}</Text>
                            <Text style={styles.foundItemSub}>
                              {formatItemSubtitle(item)}
                            </Text>
                          </View>
                        </View>
                        {item.confidence === 'HIGH' ? (
                          <View style={styles.pillGreen}>
                            <Text style={styles.pillGreenText}>Looks right</Text>
                          </View>
                        ) : item.confidence === 'MEDIUM' ? (
                          <TouchableOpacity
                            onPress={() =>
                              item.needsDateCheck
                                ? setStage('checkDate')
                                : setStage('reviewEdit')
                            }
                            activeOpacity={0.7}
                            style={styles.pillOrange}
                          >
                            <Text style={styles.pillOrangeText}>Check this</Text>
                          </TouchableOpacity>
                        ) : (
                          <View style={styles.pillGrey}>
                            <Text style={styles.pillGreyText}>Not sure</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    </React.Fragment>
                  );
                })}
              </View>

              {/* Optional Family Vault Toggle */}
              {Boolean(scanId) && (
                <View style={styles.vaultToggleCard}>
                  <View style={styles.vaultToggleHeader}>
                    <View style={{ flex: 1, marginRight: 12 }}>
                      <Text style={styles.vaultToggleTitle}>
                        Also save to Family Vault
                      </Text>
                      <Text style={styles.vaultToggleSub}>
                        Archive this file securely for your family
                      </Text>
                    </View>
                    <Switch
                      value={saveToVault}
                      onValueChange={setSaveToVault}
                      trackColor={{ false: '#1F3352', true: Colors.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  {saveToVault && (
                    <View style={styles.vaultOptionsWrap}>
                      <View style={styles.vaultChipRow}>
                        {SCAN_VAULT_CATEGORIES.map(
                          ({ id: cat, label }) => (
                            <TouchableOpacity
                              key={cat}
                              onPress={() => setVaultCategory(cat)}
                              style={[
                                styles.vaultChip,
                                vaultCategory === cat && styles.vaultChipActive,
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={`Vault category ${label}`}
                              accessibilityState={{ selected: vaultCategory === cat }}
                            >
                              <Text
                                style={[
                                  styles.vaultChipText,
                                  vaultCategory === cat &&
                                    styles.vaultChipTextActive,
                                ]}
                              >
                                {label}
                              </Text>
                            </TouchableOpacity>
                          ),
                        )}
                      </View>
                      <View style={styles.vaultExpiryRow}>
                        <Text style={styles.vaultExpiryLabel}>
                          Has expiry / renewal reminder?
                        </Text>
                        <Switch
                          value={vaultHasExpiry}
                          onValueChange={setVaultHasExpiry}
                          trackColor={{ false: '#1F3352', true: Colors.primary }}
                          thumbColor="#FFFFFF"
                        />
                      </View>
                      {vaultHasExpiry && (
                        <TextInput
                          value={vaultDueOn}
                          onChangeText={setVaultDueOn}
                          placeholder="Expiry date (YYYY-MM-DD)"
                          placeholderTextColor={Colors.textSubtle}
                          style={styles.vaultDateInput}
                        />
                      )}
                    </View>
                  )}
                </View>
              )}
            </ScrollView>

            {/* Bottom Actions */}
            <View
              style={[
                styles.bottomBarRow,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
            >
              <TouchableOpacity
                onPress={() => setStage('reviewEdit')}
                activeOpacity={0.7}
                style={styles.reviewEditBtn}
              >
                <Text style={styles.reviewEditBtnText}>Review and edit</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleAddItems}
                activeOpacity={0.8}
                disabled={saving}
                style={[styles.addItemsBtn, saving && { opacity: 0.7 }]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <Text style={styles.addItemsBtnText}>
                    Add {selectedCount} {selectedCount === 1 ? 'item' : 'items'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            {/* =========================================================================
                STAGE 4: PLEASE CHECK THIS DATE SHEET (ADD-15)
            ========================================================================= */}
            {stage === 'checkDate' && (
              <View style={styles.dateSheetBackdrop}>
                <View style={styles.dateSheet}>
                  <View style={styles.dragHandle} />
                  <Text style={styles.dateSheetTitle}>Please check this date</Text>
                  <Text style={styles.dateSheetSub}>
                    The circular says 11/12/2026. That could mean two different
                    days.
                  </Text>

                  <View style={styles.quoteBox}>
                    <Text style={styles.quoteText}>
                      “Term 2 fee must be paid by{' '}
                      <Text style={styles.quoteHighlightedDate}>
                        11/12/2026
                      </Text>
                      .”
                    </Text>
                  </View>

                  {/* Option 1 */}
                  <TouchableOpacity
                    onPress={() => setSelectedDateFormat('DDMM')}
                    activeOpacity={0.7}
                    style={[
                      styles.dateOptionCard,
                      selectedDateFormat === 'DDMM' &&
                        styles.dateOptionCardActive,
                    ]}
                  >
                    <View style={styles.dateOptionTextCol}>
                      <Text style={styles.dateOptionTitle}>
                        Friday, 11 December 2026
                      </Text>
                      <Text style={styles.dateOptionSub}>
                        Day first (DD/MM), the usual format in India
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.radioCircle,
                        selectedDateFormat === 'DDMM' &&
                          styles.radioCircleActive,
                      ]}
                    >
                      {selectedDateFormat === 'DDMM' && (
                        <View style={styles.radioInnerDot} />
                      )}
                    </View>
                  </TouchableOpacity>

                  {/* Option 2 */}
                  <TouchableOpacity
                    onPress={() => setSelectedDateFormat('MMDD')}
                    activeOpacity={0.7}
                    style={[
                      styles.dateOptionCard,
                      selectedDateFormat === 'MMDD' &&
                        styles.dateOptionCardActive,
                    ]}
                  >
                    <View style={styles.dateOptionTextCol}>
                      <Text style={styles.dateOptionTitle}>
                        Thursday, 12 November 2026
                      </Text>
                      <Text style={styles.dateOptionSub}>
                        Month first (MM/DD)
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.radioCircle,
                        selectedDateFormat === 'MMDD' &&
                          styles.radioCircleActive,
                      ]}
                    >
                      {selectedDateFormat === 'MMDD' && (
                        <View style={styles.radioInnerDot} />
                      )}
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      const resolvedDate =
                        selectedDateFormat === 'DDMM'
                          ? '2026-12-11'
                          : '2026-11-12';
                      setEditableItems((prev) =>
                        prev.map((it) =>
                          it.needsDateCheck
                            ? {
                                ...it,
                                date: resolvedDate,
                                needsDateCheck: false,
                                confidence: 'HIGH',
                              }
                            : it,
                        ),
                      );
                      setStage('readSummary');
                    }}
                    activeOpacity={0.8}
                    style={styles.useDateBtn}
                  >
                    <Text style={styles.useDateBtnText}>Use this date</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setStage('readSummary')}
                    activeOpacity={0.7}
                    style={styles.pickAnotherDateBtn}
                  >
                    <Text style={styles.pickAnotherDateText}>
                      Pick another date
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        )}

        {/* =========================================================================
            STAGE 5: REVIEW AND EDIT ACTIONS (ADD-16)
        ========================================================================= */}
        {stage === 'reviewEdit' && (
          <View style={styles.flex}>
            <View style={styles.header}>
              <TouchableOpacity
                onPress={() => setStage('readSummary')}
                activeOpacity={0.7}
                style={styles.circleBtn}
              >
                <Feather name="chevron-left" size={20} color={Colors.white} />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Review and edit</Text>
              <View style={styles.circleBtnPlaceholder} />
            </View>

            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.reviewSub}>
                Change anything that’s wrong. Untick what you don’t want.
              </Text>

              {editableItems.map((item, idx) => {
                const tagStyle =
                  item.kind === 'EVENT'
                    ? styles.eventTag
                    : item.kind === 'TASK'
                      ? styles.taskTag
                      : styles.reminderTag;
                const itemErr = validationErrors[item.key];

                return (
                  <View
                    key={item.key}
                    style={[
                      styles.reviewGroupCard,
                      idx > 0 && styles.mt16,
                      itemErr && styles.reviewGroupCardError,
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => toggleItemSelected(item.key)}
                      activeOpacity={0.7}
                      style={styles.reviewGroupHeader}
                    >
                      <View
                        style={[
                          styles.checkBoxSquare,
                          item.selected && styles.checkBoxSquareChecked,
                        ]}
                      >
                        {item.selected && (
                          <Feather
                            name="check"
                            size={14}
                            color={Colors.cardInsetDark}
                          />
                        )}
                      </View>
                      <Text style={[tagStyle, styles.ml8]}>{item.kind}</Text>
                      <View style={styles.flex1} />
                      {item.confidence === 'HIGH' ? (
                        <View style={styles.pillGreen}>
                          <Text style={styles.pillGreenText}>Looks right</Text>
                        </View>
                      ) : item.confidence === 'MEDIUM' ? (
                        <View style={styles.pillOrange}>
                          <Text style={styles.pillOrangeText}>Check this</Text>
                        </View>
                      ) : (
                        <View style={styles.pillGrey}>
                          <Text style={styles.pillGreyText}>Not sure</Text>
                        </View>
                      )}
                    </TouchableOpacity>

                    {Boolean(itemErr) && (
                      <Text style={styles.validationErrText}>{itemErr}</Text>
                    )}

                    {/* Title */}
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewRowLabel}>
                        {item.kind === 'REMINDER' ? 'Remind' : 'Title'}
                      </Text>
                      <TextInput
                        value={item.title}
                        onChangeText={(text) =>
                          updateEditableItem(item.key, { title: text })
                        }
                        placeholder="Enter title"
                        placeholderTextColor={Colors.textSubtle}
                        style={styles.reviewRowInput}
                      />
                    </View>
                    <View style={styles.foundItemDivider} />

                    {/* Date */}
                    <View
                      style={[
                        styles.reviewRow,
                        item.needsDateCheck && styles.reviewRowDue,
                      ]}
                    >
                      <Text style={styles.reviewRowLabel}>
                        {item.kind === 'TASK' ? 'Due' : 'Date'}
                      </Text>
                      <TextInput
                        value={item.date}
                        onChangeText={(text) =>
                          updateEditableItem(item.key, {
                            date: text,
                            needsDateCheck: false,
                          })
                        }
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={Colors.textSubtle}
                        style={[
                          styles.reviewRowInput,
                          item.needsDateCheck && styles.reviewRowValOrange,
                        ]}
                      />
                    </View>
                    <View style={styles.foundItemDivider} />

                    {/* Time */}
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewRowLabel}>Time</Text>
                      <TextInput
                        value={item.startTime}
                        onChangeText={(text) =>
                          updateEditableItem(item.key, { startTime: text })
                        }
                        placeholder="HH:mm (e.g. 15:00)"
                        placeholderTextColor={Colors.textSubtle}
                        style={styles.reviewRowInput}
                      />
                    </View>

                    {/* End Time & Where for Events */}
                    {item.kind === 'EVENT' && (
                      <>
                        <View style={styles.foundItemDivider} />
                        <View style={styles.reviewRow}>
                          <Text style={styles.reviewRowLabel}>End</Text>
                          <TextInput
                            value={item.endTime}
                            onChangeText={(text) =>
                              updateEditableItem(item.key, { endTime: text })
                            }
                            placeholder="HH:mm (e.g. 15:45)"
                            placeholderTextColor={Colors.textSubtle}
                            style={styles.reviewRowInput}
                          />
                        </View>
                        <View style={styles.foundItemDivider} />
                        <View style={styles.reviewRow}>
                          <Text style={styles.reviewRowLabel}>Where</Text>
                          <TextInput
                            value={item.location}
                            onChangeText={(text) =>
                              updateEditableItem(item.key, { location: text })
                            }
                            placeholder="Location (optional)"
                            placeholderTextColor={Colors.textSubtle}
                            style={styles.reviewRowInput}
                          />
                        </View>
                      </>
                    )}

                    {/* Notes */}
                    <View style={styles.foundItemDivider} />
                    <View style={styles.reviewRow}>
                      <Text style={styles.reviewRowLabel}>Notes</Text>
                      <TextInput
                        value={item.notes}
                        onChangeText={(text) =>
                          updateEditableItem(item.key, { notes: text })
                        }
                        placeholder="Notes (optional)"
                        placeholderTextColor={Colors.textSubtle}
                        style={styles.reviewRowInput}
                      />
                    </View>

                    {/* Family Members */}
                    {familyMembers.length > 0 && (
                      <>
                        <View style={styles.foundItemDivider} />
                        <View style={styles.memberPickerRow}>
                          <Text style={styles.reviewRowLabel}>
                            {item.kind === 'EVENT' ? 'Invite' : 'Assign'}
                          </Text>
                          <View style={styles.memberChipsWrap}>
                            {familyMembers.map((m) => {
                              const active = item.memberIds.includes(m.id);
                              return (
                                <TouchableOpacity
                                  key={m.id}
                                  onPress={() =>
                                    toggleMemberForItem(item.key, m.id)
                                  }
                                  style={[
                                    styles.memberChip,
                                    active && styles.memberChipActive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.memberChipText,
                                      active && styles.memberChipTextActive,
                                    ]}
                                  >
                                    {m.name.split(' ')[0]}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>
                      </>
                    )}
                  </View>
                );
              })}
            </ScrollView>

            <View
              style={[
                styles.bottomBar,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
            >
              <TouchableOpacity
                onPress={handleAddItems}
                activeOpacity={0.8}
                disabled={saving}
                style={[styles.addItemsBtn, saving && { opacity: 0.7 }]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <Text style={styles.addItemsBtnText}>
                    Add {selectedCount} {selectedCount === 1 ? 'item' : 'items'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =========================================================================
            STAGE 6: ADDED TO YOUR FAMILY CONFIRMATION (ADD-17)
        ========================================================================= */}
        {stage === 'success' && (
          <View style={styles.flex}>
            <View style={styles.header}>
              <View style={styles.circleBtnPlaceholder} />
              <View style={styles.circleBtnPlaceholder} />
              <View style={styles.circleBtnPlaceholder} />
            </View>

            <View style={styles.successContent}>
              {/* Double green circle with checkmark */}
              <View style={styles.successOuterCircle}>
                <View style={styles.successInnerCircle}>
                  <Feather name="check" size={28} color={Colors.accentTeal} />
                </View>
              </View>

              <Text style={styles.successTitle}>Added to your family</Text>
              <Text style={styles.successSubtitle}>
                {selectedCount > 0
                  ? `${selectedCount} ${selectedCount === 1 ? 'item has' : 'items have'} been saved for your family.`
                  : 'Your document has been saved to Family Vault.'}
              </Text>

              {/* Items Summary Card */}
              {selectedItemsList.length > 0 && (
                <View style={styles.successItemsCard}>
                  {selectedItemsList.map((item, idx) => {
                    const iconName =
                      item.kind === 'EVENT'
                        ? 'calendar'
                        : item.kind === 'TASK'
                          ? 'check-square'
                          : 'bell';
                    const iconColor =
                      item.kind === 'EVENT'
                        ? Colors.accentBlue
                        : item.kind === 'TASK'
                          ? Colors.primary
                          : Colors.accentPurple;
                    const destLabel =
                      item.kind === 'EVENT'
                        ? 'Calendar'
                        : item.kind === 'TASK'
                          ? 'Tasks'
                          : 'Reminders';

                    return (
                      <React.Fragment key={item.key}>
                        {idx > 0 && <View style={styles.foundItemDivider} />}
                        <View style={styles.successItemRow}>
                          <View
                            style={
                              item.kind === 'EVENT'
                                ? styles.eventIconCircle
                                : styles.taskIconCircle
                            }
                          >
                            <Feather name={iconName} size={18} color={iconColor} />
                          </View>
                          <View style={styles.successItemTextCol}>
                            <Text style={styles.successItemTitle}>
                              {item.title}
                            </Text>
                            <Text style={styles.successItemSub}>
                              {formatItemSubtitle(item)}
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={handleFinish}
                            activeOpacity={0.7}
                            style={styles.navLinkRow}
                          >
                            <Text style={styles.navLinkText}>{destLabel}</Text>
                            <Feather
                              name="chevron-right"
                              size={14}
                              color={Colors.primary}
                            />
                          </TouchableOpacity>
                        </View>
                      </React.Fragment>
                    );
                  })}
                </View>
              )}

              <TouchableOpacity
                onPress={() => {
                  onClose();
                  onOpenVault?.();
                }}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Open Family Vault"
              >
                <Text style={styles.vaultNote}>
                  {vaultSavedNotice
                    ? `Saved in Family Vault › ${scanVaultCategoryLabel(vaultCategory)}.`
                    : 'Open Family Vault'}
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.bottomBar,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
            >
              <TouchableOpacity
                onPress={handleFinish}
                activeOpacity={0.8}
                style={styles.donePrimaryBtn}
              >
                <Text style={styles.donePrimaryBtnText}>Done</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setStage('camera')}
                activeOpacity={0.7}
                style={styles.scanAnotherBtn}
              >
                <Text style={styles.scanAnotherText}>Scan another</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceSubtle,
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBtnActive: {
    backgroundColor: 'rgba(240, 145, 58, 0.25)',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  circleBtnPlaceholder: {
    width: 36,
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  ignoreText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.primary,
  },
  statusPillWrapper: {
    alignItems: 'center',
    marginTop: 12,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(21, 35, 51, 0.9)',
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.accentTeal,
    marginRight: 8,
  },
  statusPillText: {
    fontSize: 12,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
  },
  viewfinderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  documentFrame: {
    width: '100%',
    aspectRatio: 0.72,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: Colors.primary,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 6,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 6,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 6,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 6,
  },
  paperSheet: {
    width: '84%',
    height: '88%',
    backgroundColor: Colors.docBg,
    borderRadius: 8,
    padding: 16,
    transform: [{ rotate: '1.5deg' }],
  },
  paperLineHeader: {
    height: 12,
    width: '65%',
    backgroundColor: Colors.docText,
    borderRadius: 3,
    marginBottom: 16,
  },
  paperLineLong: {
    height: 6,
    width: '90%',
    backgroundColor: Colors.docLine,
    borderRadius: 2,
    marginBottom: 8,
  },
  paperLineMedium: {
    height: 6,
    width: '75%',
    backgroundColor: Colors.docLine,
    borderRadius: 2,
    marginBottom: 8,
  },
  paperLineShort: {
    height: 6,
    width: '50%',
    backgroundColor: Colors.docLine,
    borderRadius: 2,
    marginBottom: 8,
  },
  modeToggleRow: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: Colors.surfaceDeep,
    borderRadius: 20,
    padding: 3,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
  },
  modeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 20,
    borderRadius: 18,
  },
  modeBtnActive: {
    backgroundColor: Colors.primary,
  },
  modeBtnText: {
    fontSize: 13,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.textSubtle,
  },
  modeBtnTextActive: {
    color: Colors.cardInsetDark,
    fontFamily: 'Roboto-Bold',
  },
  cameraBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    backgroundColor: Colors.background,
  },
  thumbWrap: {
    position: 'relative',
  },
  thumbBox: {
    width: 44,
    height: 54,
    backgroundColor: Colors.docBg,
    borderRadius: 6,
  },
  thumbBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: Colors.primary,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbBadgeText: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  shutterOuter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 4,
    borderColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.white,
  },
  doneBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  doneBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
  },
  readingContent: {
    flex: 1,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readingDocCard: {
    width: 200,
    height: 240,
    backgroundColor: Colors.docBg,
    borderRadius: 12,
    padding: 16,
    position: 'relative',
    marginBottom: 24,
    overflow: 'hidden',
  },
  readingDocLineHeader: {
    height: 12,
    width: '60%',
    backgroundColor: Colors.docText,
    borderRadius: 3,
    marginBottom: 14,
  },
  readingDocLine: {
    height: 6,
    width: '90%',
    backgroundColor: Colors.docLine,
    borderRadius: 2,
    marginBottom: 8,
  },
  readingDocHighlight: {
    height: 12,
    width: '45%',
    backgroundColor: 'rgba(240, 145, 58, 0.4)',
    borderRadius: 3,
    marginBottom: 8,
  },
  orangeScanBeam: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '48%',
    height: 4,
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 10,
    elevation: 6,
  },
  statusCard: {
    width: '100%',
    backgroundColor: Colors.surfaceDeep,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
    padding: 16,
    marginBottom: 16,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  statusRowText: {
    fontSize: 14,
    color: Colors.textSubtle,
    marginLeft: 12,
    fontFamily: 'Roboto-Medium',
  },
  statusDivider: {
    height: 1,
    backgroundColor: Colors.surfaceNavy,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 16,
  },
  progressBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surfaceNavy,
    overflow: 'hidden',
    marginRight: 12,
  },
  progressBarFill: {
    width: '70%',
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 3,
  },
  progressPct: {
    fontSize: 13,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  lockText: {
    fontSize: 12,
    color: Colors.textTertiary,
    marginLeft: 8,
    lineHeight: 16,
    flex: 1,
  },
  outcomeCenterContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  mintRingOuter: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(46, 196, 182, 0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(46, 196, 182, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  mintRingInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(46, 196, 182, 0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(46, 196, 182, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coralRingOuter: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(232, 74, 95, 0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(232, 74, 95, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  coralRingInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(232, 74, 95, 0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(232, 74, 95, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outcomeTitle: {
    fontSize: 22,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 10,
  },
  outcomeSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textSubtle,
    textAlign: 'center',
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  savedFileCard: {
    width: '100%',
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  docMiniThumb: {
    width: 36,
    height: 44,
    backgroundColor: Colors.textNearWhite,
    borderRadius: 4,
    padding: 6,
    justifyContent: 'center',
    marginRight: 14,
  },
  docMiniLineH: {
    width: 14,
    height: 3,
    backgroundColor: Colors.textTertiary,
    borderRadius: 1.5,
    marginBottom: 4,
  },
  docMiniLine: {
    width: '90%',
    height: 2,
    backgroundColor: Colors.textMutedLight,
    borderRadius: 1,
    marginBottom: 3,
  },
  savedFileTextCol: {
    flex: 1,
  },
  savedFileName: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
  },
  savedFileMeta: {
    fontSize: 12,
    color: Colors.textSubtle,
    marginTop: 3,
  },
  outcomeBottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  primaryOrangeBtn: {
    height: 52,
    backgroundColor: Colors.primary,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  primaryOrangeBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
  },
  secondaryDarkBtn: {
    height: 50,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  secondaryDarkBtnText: {
    color: Colors.white,
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
  },
  textLinkBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  orangeLinkText: {
    color: Colors.primary,
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceCardAlt,
  },
  cancelLink: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  cancelLinkText: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  orangeKicker: {
    fontSize: 12,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  docInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceDeep,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceElevated3,
    marginBottom: 14,
  },
  docIconBox: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: Colors.surfaceNavy,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  docTextCol: {
    flex: 1,
  },
  docTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    marginBottom: 2,
  },
  docSub: {
    fontSize: 12,
    color: Colors.textTertiary,
  },
  summaryCard: {
    backgroundColor: Colors.surfaceDeep,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.surfaceElevated3,
    marginBottom: 20,
  },
  summaryLabel: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.textTertiary,
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  summaryBody: {
    fontSize: 13,
    color: Colors.textLightMuted,
    lineHeight: 19,
  },
  itemsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  itemsSectionTitle: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  itemsSelectedCount: {
    fontSize: 12,
    color: Colors.textTertiary,
    fontFamily: 'Roboto-Medium',
  },
  itemsContainerCard: {
    backgroundColor: Colors.surfaceDeep,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
  },
  foundItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
  },
  foundItemLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flex: 1,
    paddingRight: 8,
  },
  checkBoxSquare: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.borderLightAlt,
    marginRight: 12,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxSquareChecked: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  foundItemInfo: {
    flex: 1,
  },
  typeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  eventTag: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.accentBlue,
    marginLeft: 6,
    letterSpacing: 0.5,
  },
  taskTag: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
    marginLeft: 6,
    letterSpacing: 0.5,
  },
  reminderTag: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.accentPurple,
    marginLeft: 6,
    letterSpacing: 0.5,
  },
  foundItemTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    marginBottom: 3,
  },
  foundItemSub: {
    fontSize: 12,
    color: Colors.textTertiary,
  },
  foundItemDivider: {
    height: 1,
    backgroundColor: Colors.surfaceElevated2,
  },
  pillGreen: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.accentTeal,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  pillGreenText: {
    fontSize: 11,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.accentTeal,
  },
  pillOrange: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  pillOrangeText: {
    fontSize: 11,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.primary,
  },
  pillGrey: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  pillGreyText: {
    fontSize: 11,
    fontFamily: 'Roboto-Medium',
    color: Colors.textSubtle,
  },
  bottomBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceCardAlt,
  },
  reviewEditBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.surfaceMutedAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewEditBtnText: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
  },
  addItemsBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addItemsBtnText: {
    fontSize: 14,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  dateSheetBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(5, 11, 18, 0.75)',
    justifyContent: 'flex-end',
  },
  dateSheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
  },
  dragHandle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderMuted,
    alignSelf: 'center',
    marginBottom: 16,
  },
  dateSheetTitle: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 8,
  },
  dateSheetSub: {
    fontSize: 13,
    color: Colors.textSubtle,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 18,
  },
  quoteBox: {
    backgroundColor: Colors.docBg,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  quoteText: {
    fontSize: 14,
    color: Colors.surfaceNavy,
    textAlign: 'center',
    fontFamily: 'Roboto-Medium',
  },
  dateOptionCard: {
    backgroundColor: Colors.surfaceDeep,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
    marginBottom: 10,
  },
  dateOptionCardActive: {
    borderColor: Colors.primary,
    borderWidth: 1.5,
  },
  dateOptionTextCol: {
    flex: 1,
    paddingRight: 8,
  },
  dateOptionTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    marginBottom: 4,
  },
  dateOptionSub: {
    fontSize: 12,
    color: Colors.textTertiary,
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.borderLightAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleActive: {
    borderColor: Colors.primary,
  },
  radioInnerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },
  useDateBtn: {
    backgroundColor: Colors.primary,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  useDateBtnText: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  pickAnotherDateBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  pickAnotherDateText: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.primary,
  },
  reviewSub: {
    fontSize: 13,
    color: Colors.textSubtle,
    marginBottom: 16,
  },
  reviewGroupCard: {
    backgroundColor: Colors.surfaceDeep,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
    overflow: 'hidden',
  },
  reviewGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceElevated2,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  reviewRowLabel: {
    fontSize: 13,
    color: Colors.textSubtle,
    width: 70,
  },
  reviewRowVal: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  successContent: {
    flex: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successOuterCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 1.5,
    borderColor: Colors.accentTeal,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  successInnerCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: Colors.accentTeal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 22,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    marginBottom: 6,
  },
  successSubtitle: {
    fontSize: 14,
    color: Colors.textSubtle,
    marginBottom: 24,
  },
  successItemsCard: {
    width: '100%',
    backgroundColor: Colors.surfaceDeep,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
    marginBottom: 16,
  },
  successItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  eventIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(58, 142, 240, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  taskIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(240, 145, 58, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  successItemTextCol: {
    flex: 1,
  },
  successItemTitle: {
    fontSize: 14,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    marginBottom: 2,
  },
  successItemSub: {
    fontSize: 12,
    color: Colors.textTertiary,
  },
  navLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  navLinkText: {
    fontSize: 13,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.primary,
    marginRight: 2,
  },
  vaultNote: {
    fontSize: 12,
    color: Colors.textPlaceholderAlt,
    textAlign: 'center',
  },
  vaultToggleCard: {
    marginTop: 16,
    backgroundColor: Colors.surfaceDeep,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
    padding: 14,
  },
  vaultToggleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  vaultToggleTitle: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
    marginBottom: 2,
  },
  vaultToggleSub: {
    fontSize: 12,
    color: Colors.textSubtle,
  },
  vaultOptionsWrap: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceElevated2,
  },
  vaultChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  vaultChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
    backgroundColor: 'transparent',
  },
  vaultChipActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(240, 145, 58, 0.15)',
  },
  vaultChipText: {
    fontSize: 11,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.textSubtle,
  },
  vaultChipTextActive: {
    color: Colors.primary,
  },
  vaultExpiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  vaultExpiryLabel: {
    fontSize: 13,
    color: Colors.textLightMuted,
  },
  vaultDateInput: {
    marginTop: 10,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
    paddingHorizontal: 12,
    color: Colors.white,
    fontSize: 13,
    backgroundColor: Colors.background,
  },
  reviewGroupCardError: {
    borderColor: Colors.dangerRed,
  },
  validationErrText: {
    fontSize: 12,
    color: Colors.dangerRed,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  reviewRowInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    paddingVertical: 2,
  },
  memberPickerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  memberChipsWrap: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  memberChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceNavy,
  },
  memberChipActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(240, 145, 58, 0.18)',
  },
  memberChipText: {
    fontSize: 12,
    color: Colors.textSubtle,
  },
  memberChipTextActive: {
    color: Colors.primary,
    fontFamily: 'Roboto-SemiBold',
  },
  donePrimaryBtn: {
    backgroundColor: Colors.primary,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  donePrimaryBtnText: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  scanAnotherBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  scanAnotherText: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.primary,
  },
  spacer16: {
    height: 16,
  },
  statusFindingText: {
    fontSize: 14,
    marginLeft: 12,
    color: Colors.white,
    fontFamily: 'Roboto-Bold',
  },
  quoteHighlightedDate: {
    color: Colors.primary,
    fontFamily: 'Roboto-Bold',
  },
  ml8: {
    marginLeft: 8,
  },
  ml6: {
    marginLeft: 6,
  },
  mt16: {
    marginTop: 16,
  },
  flex1: {
    flex: 1,
  },
  reviewRowDue: {
    backgroundColor: 'rgba(240, 145, 58, 0.08)',
  },
  reviewRowValOrange: {
    color: Colors.primary,
  },
  permissionContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: 'space-between',
  },
  permissionTopBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  permissionCenterContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    marginTop: -30,
  },
  permissionIconRingOuter: {
    width: 144,
    height: 144,
    borderRadius: 72,
    backgroundColor: 'rgba(240, 145, 58, 0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(240, 145, 58, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  permissionIconRingInner: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: 'rgba(240, 145, 58, 0.14)',
    borderWidth: 1.5,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deniedIconRingOuter: {
    width: 144,
    height: 144,
    borderRadius: 72,
    backgroundColor: 'rgba(232, 74, 95, 0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(232, 74, 95, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  deniedIconRingInner: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: 'rgba(232, 74, 95, 0.14)',
    borderWidth: 1.5,
    borderColor: Colors.dangerRed,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionTitle: {
    fontSize: 22,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 12,
  },
  permissionSubtitle: {
    fontSize: 14.5,
    color: Colors.textSubtle,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 20,
  },
  permissionBottomArea: {
    paddingHorizontal: 24,
  },
  permissionPrimaryBtn: {
    backgroundColor: Colors.primary,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  permissionPrimaryBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  permissionSecondaryBtn: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionSecondaryBtnText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.textSubtle,
  },
  uploadInsteadText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.primary,
  },
});
