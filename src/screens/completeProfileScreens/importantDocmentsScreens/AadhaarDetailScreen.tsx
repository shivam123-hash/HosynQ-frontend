import React, { useState } from 'react';
import DocumentVisibilityRow from './DocumentVisibilityRow';
import type { Visibility } from '../../../components/VisibilityDropdown';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  TouchableOpacity,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../../../units/Colors';
import CommonBtn from '../../../components/CommonBtn';
import { AppConfirmationModal, ThreeDotsLoader } from '../../../components';
import DocumentPagesViewer, { DocumentPage } from '../components/DocumentPagesViewer';
import { formatAadhaarForDisplay } from './documentPayloadUtils';
import { appAlert } from '../../../components/AppAlert';

export interface AadhaarDetailScreenProps {
  /** Who can see the document, as saved; shown when given. */
  visibility?: Visibility;
  userName?: string;
  aadhaarNumber?: string;
  fullName?: string;
  isMasked?: boolean;
  /** False when no photo of the card was uploaded. */
  hasFile?: boolean;
  fileName?: string;
  fileDetails?: string;
  /** "Front & Back attached", "Front attached", "Not uploaded". */
  photosLabel?: string;
  pages?: DocumentPage[];
  isDeleting?: boolean;
  onBack?: () => void;
  onOptionsPress?: () => void;
  onDeletePress?: () => void;
  onViewFile?: () => void;
  onEditPress?: () => void;
}

const AadhaarDetailScreen: React.FC<AadhaarDetailScreenProps> = ({
  userName = '',
  aadhaarNumber = '',
  fullName = '',
  isMasked = true,
  hasFile = false,
  fileName = 'Aadhaar',
  fileDetails = '',
  photosLabel = 'Not uploaded',
  pages = [],
  isDeleting = false,
  onBack,
  onOptionsPress,
  onDeletePress,
  onViewFile,
  onEditPress,
  visibility,
}) => {
  const insets = useSafeAreaInsets();
  const [isDeleteModalVisible, setIsDeleteModalVisible] = useState(false);
  const [isViewerVisible, setIsViewerVisible] = useState(false);
  // Only the last four are kept when the number was saved that way, so there is nothing to reveal.
  const hasFullNumber = /^\d{12}$/.test(aadhaarNumber.replace(/\s/g, ''));
  const [maskState, setMaskState] = useState(isMasked || !hasFullNumber);

  const handleViewFile = () => {
    onViewFile?.();
    if (pages.length > 0) {
      setIsViewerVisible(true);
    } else {
      appAlert('No photo', 'No photo of this Aadhaar card was uploaded.');
    }
  };

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <StatusBar barStyle="light-content" />

      {/* Header */}
      <View style={styles.headerContainer}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onBack}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Feather name="chevron-left" size={22} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitleText}>Aadhaar</Text>
          <Text style={styles.headerSubtitleText}>{userName}</Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setIsDeleteModalVisible(true)}
          disabled={isDeleting}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel="Delete Aadhaar"
        >
          {isDeleting ? (
            <ThreeDotsLoader color="#EF4444" size={5} spacing={3} />
          ) : (
            <Feather name="trash-2" size={19} color="#EF4444" />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Security Banner */}
        <View style={styles.securityBanner}>
          <Feather
            name="shield"
            size={18}
            color="#10B981"
            style={styles.securityIcon}
          />
          <View style={styles.securityTextContainer}>
            <Text style={styles.securityTitle}>Saved in Family Vault</Text>
            <Text style={styles.securitySubtitle}>
              Protected with end-to-end 256-bit AES encryption.
            </Text>
          </View>
        </View>

        {/* File Card */}
        <View style={styles.fileCard}>
          <View style={styles.fileIconBadge}>
            <Feather
              name={hasFile ? 'credit-card' : 'image'}
              size={18}
              color={hasFile ? '#F0913A' : '#64748B'}
            />
          </View>
          <View style={styles.fileInfo}>
            <Text style={styles.fileNameText} numberOfLines={1}>
              {hasFile ? fileName : 'No Aadhaar card uploaded'}
            </Text>
            <Text style={styles.fileDetailsText}>
              {hasFile ? fileDetails : 'Tap Edit to add a photo'}
            </Text>
          </View>
          {hasFile ? (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleViewFile}
              style={styles.eyeButton}
              accessibilityRole="button"
              accessibilityLabel="View document file"
            >
              <Feather name="eye" size={20} color="#F0913A" />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Details Card */}
        <View style={styles.detailsCard}>
          {/* Row 1: Aadhaar number */}
          <View style={styles.detailRow}>
            <View style={styles.detailIconBox}>
              <Feather name="credit-card" size={17} color="#8E9BAE" />
            </View>
            <View style={styles.detailTextContainer}>
              <Text style={styles.detailLabel}>Aadhaar number</Text>
              <Text style={styles.detailValue}>
                {formatAadhaarForDisplay(aadhaarNumber, maskState)}
              </Text>
            </View>
            <Feather name="lock" size={15} color="#64748B" />
          </View>

          <View style={styles.divider} />

          {/* Row 2: Name */}
          <View style={styles.detailRow}>
            <View style={styles.detailIconBox}>
              <Feather name="user" size={17} color="#8E9BAE" />
            </View>
            <View style={styles.detailTextContainer}>
              <Text style={styles.detailLabel}>Name on Aadhaar</Text>
              <Text style={styles.detailValue}>{fullName || '—'}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Row 3: Verification */}
          <View style={styles.detailRow}>
            <View style={styles.detailIconBox}>
              <Feather name="check-circle" size={17} color="#10B981" />
            </View>
            <View style={styles.detailTextContainer}>
              <Text style={styles.detailLabel}>Document status</Text>
              <Text style={[styles.detailValue, { color: '#10B981' }]}>
                Verified Government ID
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Row 4: Photos */}
          <View style={styles.detailRow}>
            <View style={styles.detailIconBox}>
              <Feather name="image" size={17} color="#8E9BAE" />
            </View>
            <View style={styles.detailTextContainer}>
              <Text style={styles.detailLabel}>Photos</Text>
              <Text style={styles.detailValue}>{photosLabel}</Text>
            </View>
          </View>
        </View>

        {/* Privacy Card */}
        <View style={styles.privacyCard}>
          <View style={styles.privacyHeaderRow}>
            <View style={styles.privacyTextContainer}>
              <Text style={styles.privacyTitle}>Masked Aadhaar</Text>
              <Text style={styles.privacySubtitle}>
                {hasFullNumber
                  ? 'Keep only last 4 digits visible for maximum identity protection.'
                  : 'Only the last 4 digits are saved for this Aadhaar.'}
              </Text>
            </View>
            <Switch
              value={maskState}
              disabled={!hasFullNumber}
              onValueChange={setMaskState}
              trackColor={{ false: '#334155', true: '#F0913A' }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>
        <DocumentVisibilityRow visibility={visibility} />
      </ScrollView>

      {/* Bottom Button */}
      <View style={styles.bottomBar}>
        <CommonBtn
          title="Edit"
          onPress={onEditPress || onBack}
          backgroundColor={Colors.primary || '#F0913A'}
          textColor="#FFFFFF"
          height={52}
          borderRadius={26}
        />
      </View>

      <DocumentPagesViewer
        visible={isViewerVisible}
        title={fileName}
        pages={pages}
        onClose={() => setIsViewerVisible(false)}
      />

      {/* Delete Aadhaar Confirmation Modal */}
      <AppConfirmationModal
        visible={isDeleteModalVisible}
        title="Delete Aadhaar?"
        message="Are you sure you want to delete this Aadhaar document? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        isDestructive={true}
        loading={isDeleting}
        iconName="trash-2"
        onConfirm={() => {
          setIsDeleteModalVisible(false);
          onDeletePress?.();
        }}
        onCancel={() => setIsDeleteModalVisible(false)}
      />
    </View>
  );
};

export default AadhaarDetailScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background || '#0A111F',
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleText: {
    color: '#FFFFFF',
    fontSize: RFValue(15),
    fontFamily: 'Roboto-Bold',
  },
  headerSubtitleText: {
    color: '#8E9BAE',
    fontSize: RFValue(11),
    marginTop: 2,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  securityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  securityIcon: {
    marginRight: 10,
  },
  securityTextContainer: {
    flex: 1,
  },
  securityTitle: {
    color: '#10B981',
    fontSize: RFValue(13),
    fontFamily: 'Roboto-Bold',
  },
  securitySubtitle: {
    color: '#CBD5E1',
    fontSize: RFValue(11),
    marginTop: 2,
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#152033',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  fileIconBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  fileInfo: {
    flex: 1,
  },
  fileNameText: {
    color: '#FFFFFF',
    fontSize: RFValue(13),
    fontFamily: 'Roboto-SemiBold',
  },
  fileDetailsText: {
    color: '#8E9BAE',
    fontSize: RFValue(11),
    marginTop: 3,
  },
  eyeButton: {
    padding: 8,
  },
  detailsCard: {
    backgroundColor: '#152033',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 18,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  detailIconBox: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  detailTextContainer: {
    flex: 1,
  },
  detailLabel: {
    color: '#8E9BAE',
    fontSize: RFValue(10.5),
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  detailValue: {
    color: '#FFFFFF',
    fontSize: RFValue(13),
    fontFamily: 'Roboto-SemiBold',
    marginTop: 3,
  },
  divider: {
    height: 1,
    backgroundColor: '#1E293B',
    marginVertical: 4,
  },
  privacyCard: {
    backgroundColor: '#152033',
    borderRadius: 16,
    padding: 16,
    marginBottom: 18,
  },
  privacyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  privacyTextContainer: {
    flex: 1,
    paddingRight: 12,
  },
  privacyTitle: {
    color: '#FFFFFF',
    fontSize: RFValue(13),
    fontFamily: 'Roboto-SemiBold',
  },
  privacySubtitle: {
    color: '#8E9BAE',
    fontSize: RFValue(11),
    marginTop: 3,
    lineHeight: 16,
  },
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
});

