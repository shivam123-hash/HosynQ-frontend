import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TouchableWithoutFeedback,
  ScrollView,
  Alert,
  NativeModules,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import ImagePicker from 'react-native-image-crop-picker';
import Colors from '../../../units/Colors';
import { DocumentUploadFile } from '../../../services/documentsServices';
import {
  ensurePermission,
  ensureAndroidLegacyStoragePermission,
} from '../../../utils/permissions';

export type UploadErrorType = 'unsupported' | 'too_large';
export type PhotosPermissionStatus = 'prompt' | 'granted';
export type SelectedUploadFile = DocumentUploadFile;

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const BLOCKED_EXTENSIONS = new Set(['exe', 'bat', 'sh', 'dmg', 'app', 'apk', 'ipa']);

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Unknown size';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getExtension(fileName: string): string {
  const parts = fileName.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
}

export interface UploadDocumentModalProps {
  visible: boolean;
  onClose: () => void;
  onFileSelected: (fileName: string, file?: SelectedUploadFile) => void;
  onScanWithCamera?: () => void;
  initialError?: UploadErrorType;
  initialPermissionStatus?: PhotosPermissionStatus;
}

export const UploadDocumentModal: React.FC<UploadDocumentModalProps> = ({
  visible,
  onClose,
  onFileSelected,
  onScanWithCamera,
  initialError,
  initialPermissionStatus = 'granted',
}) => {
  const insets = useSafeAreaInsets();
  const [permissionStatus, setPermissionStatus] = useState<PhotosPermissionStatus>(
    initialPermissionStatus
  );
  const [errorState, setErrorState] = useState<{
    type: UploadErrorType;
    file: { name: string; detail: string };
  } | null>(() => {
    if (initialError === 'unsupported') {
      return {
        type: 'unsupported',
        file: {
          name: 'Unsupported file',
          detail: 'Unsupported format',
        },
      };
    }
    if (initialError === 'too_large') {
      return {
        type: 'too_large',
        file: {
          name: 'Large file',
          detail: 'Exceeds 25 MB limit',
        },
      };
    }
    return null;
  });

  const validateAndEmitFile = (file: SelectedUploadFile) => {
    const ext = getExtension(file.name);
    if (ext && BLOCKED_EXTENSIONS.has(ext)) {
      setErrorState({
        type: 'unsupported',
        file: {
          name: file.name,
          detail: `${ext.toUpperCase()} · ${formatBytes(file.size)}`,
        },
      });
      return;
    }
    if (file.size && file.size > MAX_UPLOAD_BYTES) {
      setErrorState({
        type: 'too_large',
        file: {
          name: file.name,
          detail: `${ext ? ext.toUpperCase() : 'File'} · ${formatBytes(file.size)}`,
        },
      });
      return;
    }
    onFileSelected(file.name, file);
    onClose();
  };

  const handleChooseFromPhotos = async () => {
    const allowed = await ensurePermission('photos', {
      title: 'Photo Library Permission Required',
      message:
        'HosynQ needs access to your Photos to read a circular, bill, or report. Please enable Photos in Settings.',
    });
    if (!allowed) return;

    try {
      const image = await ImagePicker.openPicker({
        mediaType: 'photo',
        cropping: false,
        compressImageQuality: 0.9,
      });
      if (!image?.path) return;
      const mime = image.mime || 'image/jpeg';
      const extFromMime = mime.split('/')[1] || 'jpg';
      const name =
        image.filename || `Photo_${Date.now()}.${extFromMime === 'jpeg' ? 'jpg' : extFromMime}`;
      validateAndEmitFile({
        uri: image.path,
        name,
        type: mime,
        size: image.size,
      });
    } catch (err: any) {
      if (err?.code !== 'E_PICKER_CANCELLED') {
        Alert.alert(
          'Could not open Photos',
          err?.message || 'Please try again or choose Browse Files.',
        );
      }
    }
  };

  const handleBrowseFiles = async () => {
    if (Platform.OS === 'android') {
      const storageOk = await ensureAndroidLegacyStoragePermission();
      if (!storageOk) return;
    }

    const picker =
      Platform.OS === 'ios'
        ? NativeModules.HosynQPermissions
        : NativeModules.HosynQDocumentPicker;

    if (!picker || typeof picker.pickDocument !== 'function') {
      Alert.alert(
        'Rebuild Required for Files Picker',
        'Run "npm run ios" (or "npm run android") once to compile the native Files picker into the app binary, or use "Choose from Photos".',
      );
      return;
    }

    try {
      const picked = await picker.pickDocument();
      if (!picked || !picked.uri) return;
      validateAndEmitFile({
        uri: picked.uri,
        name: picked.name || `document_${Date.now()}.pdf`,
        type: picked.type || 'application/pdf',
        size: picked.size,
      });
    } catch (err: any) {
      Alert.alert(
        'Could not open Files',
        err?.message || 'Unable to select a file right now.',
      );
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={permissionStatus === 'prompt' || !errorState}
      animationType="slide"
      onRequestClose={onClose}
    >
      {/* =========================================================================
          STAGE 1: PHOTOS / FILES PERMISSION (ADD-06)
      ========================================================================= */}
      {permissionStatus === 'prompt' && !errorState ? (
        <View style={styles.promptOverlay}>
          <View style={styles.permissionCard}>
            <Text style={styles.promptKicker}>SYSTEM PROMPT · SHOWN BY THE PHONE</Text>
            <Text style={styles.promptTitle}>“HosynQ” would like to access your photos</Text>
            <Text style={styles.promptBody}>
              The phone writes this prompt. If the person picks “Selected photos”, only those are shared.
            </Text>

            {/* Inset Orange Bordered Callout */}
            <View style={styles.hosynqLineCard}>
              <Text style={styles.hosynqLineKicker}>HOSYNQ WRITES THIS LINE</Text>
              <Text style={styles.hosynqLineText}>
                HosynQ only looks at a photo when you choose it to upload.
              </Text>
            </View>

            {/* System Actions */}
            <View style={styles.promptBtnGroup}>
              <TouchableOpacity
                onPress={() => setPermissionStatus('granted')}
                activeOpacity={0.7}
                style={styles.promptActionBtn}
                accessibilityRole="button"
                accessibilityLabel="Select Photos..."
              >
                <Text style={styles.promptActionBlueText}>Select Photos...</Text>
              </TouchableOpacity>
              <View style={styles.promptDivider} />

              <TouchableOpacity
                onPress={() => setPermissionStatus('granted')}
                activeOpacity={0.7}
                style={styles.promptActionBtn}
                accessibilityRole="button"
                accessibilityLabel="Allow Access to All Photos"
              >
                <Text style={styles.promptActionBoldBlueText}>Allow Access to All Photos</Text>
              </TouchableOpacity>
              <View style={styles.promptDivider} />

              <TouchableOpacity
                onPress={onClose}
                activeOpacity={0.7}
                style={styles.promptActionBtn}
                accessibilityRole="button"
                accessibilityLabel="Don't Allow"
              >
                <Text style={styles.promptActionMutedText}>Don’t Allow</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : errorState ? (
        /* =========================================================================
            STAGE 3: ERROR SCREENS (ADD-08 / ADD-09)
        ========================================================================= */
        <View style={[styles.errorScreenContainer, { paddingTop: insets.top }]}>
          {/* Header */}
          <View style={styles.errorHeader}>
            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.7}
              style={styles.circleBtn}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Feather name="x" size={20} color={Colors.white} />
            </TouchableOpacity>
            <Text style={styles.errorHeaderTitle}>Upload</Text>
            <View style={styles.circleBtnPlaceholder} />
          </View>

          <ScrollView
            style={styles.flex1}
            contentContainerStyle={styles.errorScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Dashed Dropzone Card */}
            <TouchableOpacity
              onPress={() => setErrorState(null)}
              activeOpacity={0.8}
              style={styles.dashedDropzone}
              accessibilityRole="button"
              accessibilityLabel="Choose a photo or PDF"
            >
              <View style={styles.dropzoneIconCircle}>
                <Feather name="upload" size={22} color={Colors.primary} />
              </View>
              <Text style={styles.dropzoneTitle}>Choose a photo or PDF</Text>
              <Text style={styles.dropzoneSubtitle}>
                PDF, JPG or JPEG · up to 25 MB
              </Text>
            </TouchableOpacity>

            {/* Selected File Card in Error State */}
            <View style={styles.errorFileCard}>
              <Feather
                name="file-text"
                size={22}
                color={Colors.accentRed}
                style={styles.mr12}
              />
              <View style={styles.errorFileInfo}>
                <Text style={styles.errorFileName} numberOfLines={1}>
                  {errorState.file.name}
                </Text>
                <Text style={styles.errorFileDetail} numberOfLines={1}>
                  {errorState.file.detail}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setErrorState(null)}
                activeOpacity={0.7}
                style={styles.removeFileBtn}
                accessibilityRole="button"
                accessibilityLabel="Remove file"
              >
                <Feather name="x" size={18} color={Colors.textSubtle} />
              </TouchableOpacity>
            </View>

            {/* Error Banner Callout */}
            <View style={styles.errorBannerCard}>
              <View style={styles.errorBannerHeaderRow}>
                <Feather
                  name="alert-circle"
                  size={18}
                  color={Colors.accentRed}
                  style={styles.mr8}
                />
                <Text style={styles.errorBannerTitle}>
                  {errorState.type === 'unsupported'
                    ? 'This file type isn’t supported'
                    : 'This file is too large'}
                </Text>
              </View>
              <Text style={styles.errorBannerBody}>
                {errorState.type === 'unsupported'
                  ? 'HosynQ can read PDF, JPG and JPEG files. Save the sheet as a PDF and try again.'
                  : 'Files can be up to 25 MB. Try scanning fewer pages, or split the PDF.'}
              </Text>
            </View>
          </ScrollView>

          {/* Bottom Actions */}
          <View
            style={[
              styles.errorBottomBar,
              { paddingBottom: Math.max(insets.bottom + 8, 20) },
            ]}
          >
            <TouchableOpacity
              onPress={() => setErrorState(null)}
              activeOpacity={0.8}
              style={styles.chooseAnotherBtn}
              accessibilityRole="button"
              accessibilityLabel="Choose another file"
            >
              <Text style={styles.chooseAnotherBtnText}>
                Choose another file
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                onClose();
                onScanWithCamera?.();
              }}
              activeOpacity={0.7}
              style={styles.scanCameraBtn}
              accessibilityRole="button"
              accessibilityLabel="Scan with camera instead"
            >
              <Text style={styles.scanCameraText}>
                Scan with camera instead
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        /* =========================================================================
            STAGE 2: GALLERY OR FILE PICKER (ADD-07)
        ========================================================================= */
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.overlay}>
            <TouchableWithoutFeedback onPress={() => {}}>
              <View
                style={[
                  styles.sheetContainer,
                  { paddingBottom: Math.max(insets.bottom + 16, 28) },
                ]}
              >
                <View style={styles.dragHandle} />

                <Text style={styles.title}>Photos or Files</Text>
                <Text style={styles.subtitle}>
                  Upload PDF, Word, Excel, text, or photo files up to 25 MB.
                </Text>

                {/* Quick Action Buttons: Photos & Browse Files */}
                <View style={styles.quickActionRow}>
                  <TouchableOpacity
                    onPress={handleChooseFromPhotos}
                    activeOpacity={0.7}
                    style={styles.quickActionBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Choose from Photos"
                  >
                    <View style={styles.photoIconCircle}>
                      <Feather name="image" size={18} color={Colors.accentRed} />
                    </View>
                    <Text style={styles.quickActionText}>Choose from Photos</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleBrowseFiles}
                    activeOpacity={0.7}
                    style={styles.quickActionBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Browse Files"
                  >
                    <View style={styles.docIconCircle}>
                      <Feather name="file-text" size={18} color={Colors.primary} />
                    </View>
                    <Text style={styles.quickActionText}>Browse Files</Text>
                  </TouchableOpacity>
                </View>

                {onScanWithCamera && (
                  <TouchableOpacity
                    onPress={() => {
                      onClose();
                      onScanWithCamera();
                    }}
                    activeOpacity={0.7}
                    style={[styles.scanCameraBtn, { marginBottom: 8 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Scan with camera instead"
                  >
                    <Text style={styles.scanCameraText}>
                      Scan with camera instead
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  onPress={onClose}
                  activeOpacity={0.7}
                  style={styles.cancelBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  promptOverlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 11, 18, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  permissionCard: {
    width: '100%',
    backgroundColor: Colors.cardBackground,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.borderMuted,
    borderRadius: 22,
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  promptKicker: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.textSubtle,
    letterSpacing: 0.8,
    textAlign: 'center',
    marginBottom: 8,
  },
  promptTitle: {
    fontSize: 17,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 8,
  },
  promptBody: {
    fontSize: 13,
    color: Colors.textSubtle,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
    paddingHorizontal: 6,
  },
  hosynqLineCard: {
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  hosynqLineKicker: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.primary,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  hosynqLineText: {
    fontSize: 13,
    fontFamily: 'Roboto-Medium',
    color: Colors.white,
    lineHeight: 18,
  },
  promptBtnGroup: {
    borderTopWidth: 1,
    borderTopColor: Colors.borderBold,
    marginHorizontal: -18,
  },
  promptActionBtn: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptDivider: {
    height: 1,
    backgroundColor: Colors.borderBold,
  },
  promptActionBlueText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.accentBlueLight,
  },
  promptActionBoldBlueText: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.accentBlueLight,
  },
  promptActionMutedText: {
    fontSize: 14,
    fontFamily: 'Roboto-Medium',
    color: Colors.textSubtle,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 11, 18, 0.75)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#122440',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.borderBold,
    maxHeight: '88%',
  },
  dragHandle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderMuted,
    alignSelf: 'center',
    marginBottom: 16,
  },
  systemKicker: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: Colors.textSubtle,
    letterSpacing: 0.8,
    textAlign: 'center',
    marginBottom: 6,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSubtle,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
    paddingHorizontal: 12,
  },
  systemPlaceholderBox: {
    height: 64,
    backgroundColor: Colors.surfaceNavyDark,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  systemPlaceholderText: {
    fontSize: 13,
    fontFamily: 'Roboto-Medium',
    color: Colors.textSubtle,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  quickActionBtn: {
    flex: 1,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.borderBold,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  photoIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(232, 74, 95, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(240, 145, 58, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionText: {
    fontSize: 12.5,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
    flex: 1,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  tabPill: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.borderBold,
  },
  tabPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  tabText: {
    fontSize: 12,
    color: Colors.textSubtle,
    fontFamily: 'Roboto-SemiBold',
  },
  tabTextActive: {
    color: Colors.cardInsetDark,
    fontFamily: 'Roboto-Bold',
  },
  scrollList: {
    maxHeight: 200,
    marginBottom: 14,
  },
  fileList: {
    gap: 10,
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.borderBold,
  },
  fileIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  photoIconBg: {
    backgroundColor: 'rgba(232, 74, 95, 0.12)',
  },
  documentIconBg: {
    backgroundColor: 'rgba(240, 145, 58, 0.12)',
  },
  fileInfo: {
    flex: 1,
  },
  fileName: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
    marginBottom: 2,
  },
  fileSize: {
    fontSize: 12,
    color: Colors.textTertiary,
  },
  cancelBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.borderBold,
  },
  cancelBtnText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
  },
  errorScreenContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  errorHeader: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.surfaceSubtle,
  },
  errorHeaderTitle: {
    fontSize: 17,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBtnPlaceholder: {
    width: 36,
  },
  errorScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  dashedDropzone: {
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: Colors.surfaceMuted,
    borderRadius: 16,
    backgroundColor: 'rgba(18, 36, 64, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 26,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  dropzoneIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropzoneTitle: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
    marginTop: 14,
  },
  dropzoneSubtitle: {
    fontSize: 13,
    color: Colors.textSubtle,
    marginTop: 4,
  },
  errorFileCard: {
    backgroundColor: Colors.errorSurfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.bannerErrorBg,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  errorFileInfo: {
    flex: 1,
  },
  errorFileName: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.white,
  },
  errorFileDetail: {
    fontSize: 13,
    color: Colors.textSubtle,
    marginTop: 3,
  },
  removeFileBtn: {
    padding: 4,
  },
  errorBannerCard: {
    backgroundColor: Colors.errorSurface,
    borderWidth: 1,
    borderColor: Colors.bannerErrorBg,
    borderRadius: 14,
    padding: 16,
  },
  errorBannerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  errorBannerTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: Colors.dangerRed,
  },
  errorBannerBody: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textLightMuted,
    marginTop: 8,
  },
  errorBottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceSubtle,
  },
  chooseAnotherBtn: {
    height: 54,
    backgroundColor: Colors.primary,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  chooseAnotherBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: Colors.white,
  },
  scanCameraBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  scanCameraText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: Colors.primary,
  },
  mr12: {
    marginRight: 12,
  },
  mr8: {
    marginRight: 8,
  },
  flex1: {
    flex: 1,
  },
});
