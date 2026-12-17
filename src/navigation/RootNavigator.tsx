import React from 'react';
import { Platform } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { RootStackParamList, AuthStackParamList } from './types';
import AuthNavigator from './AuthNavigator';
import ProfileNavigator from './ProfileNavigator';
import YourBriefScreen from '../screens/mainScreens/yourBriefScreen/YourBriefScreen';
import SearchScreen from '../screens/mainScreens/searchScreen/SearchScreen';
import NeedsAttentionScreen from '../screens/mainScreens/needsAttentionScreen/NeedsAttentionScreen';
import { RemindersScreen } from '../screens/mainScreens/remindersScreen';
import NotificationsScreen from '../screens/mainScreens/notificationsScreen/NotificationsScreen';
import ComingSoonScreen from '../screens/mainScreens/ComingSoonScreen';
import ImportantDocumentsScreen from '../screens/completeProfileScreens/importantDocmentsScreens/ImportantDocumentsScreen';
import MainTabScreen from '../screens/mainScreens/mainTabScreen/MainTabScreen';
import MembersScreen from '../screens/mainScreens/familyPulse/MembersScreen';
import FamilyHubScreen from '../screens/mainScreens/familyPulse/FamilyHubScreen';
import FamilyPulseScreen from '../screens/mainScreens/familyPulse/FamilyPulseScreen';
import { pulseParamsFromNotification } from './pulseNotificationRoute';
import JoinRequestsScreen from '../screens/mainScreens/familyPulse/JoinRequestsScreen';
import InviteAdultScreen from '../screens/mainScreens/familyPulse/InviteAdultScreen';
import InvitationSentScreen from '../screens/mainScreens/familyPulse/InvitationSentScreen';
import AddChildScreen from '../screens/mainScreens/familyPulse/AddChildScreen';
import ChangeRoleScreen from '../screens/mainScreens/familyPulse/ChangeRoleScreen';
import FamilyActionConfirmationScreen from '../screens/mainScreens/familyPulse/FamilyActionConfirmationScreen';
import TransferOwnershipScreen from '../screens/mainScreens/familyPulse/TransferOwnershipScreen';
import DeleteFamilyScreen from '../screens/mainScreens/familyPulse/DeleteFamilyScreen';
import StaffScreen from '../screens/mainScreens/familyPulse/StaffScreen';
import AddStaffScreen from '../screens/mainScreens/familyPulse/AddStaffScreen';
import {
  MemberProfileScreen,
  SensitiveDataConsentScreen,
  PersonalInfoSectionScreen,
  EducationSectionScreen,
  ImportantDocumentsSectionScreen,
  HealthProfileSectionScreen,
  VaccinationSectionScreen,
  InterestsActivitiesSectionScreen,
  ProfileCompleteScreen,
} from '../screens/mainScreens/memberProfile';
import {
  FamilyVaultScreen,
  DocumentsRenewalsScreen,
  InsuranceVaultScreen,
  WarrantiesBillsScreen,
  HomeAssetsScreen,
  ImportantContactsScreen,
  ScansUploadsScreen,
  VaultItemDetailScreen,
} from '../screens/mainScreens/familyVault';
import {
  MyProfileScreen,
  EditProfileScreen,
  NotificationPreferencesScreen,
  PrivacyConsentScreen,
  ConsentLedgerScreen,
  PrivacyNoticeScreen,
  DataRequestsScreen,
  RequestStatusScreen,
  SecurityScreen,
  DevicesSessionsScreen,
  UnlockMethodScreen,
  SubscriptionScreen,
  PlansTrialScreen,
  StartFreeTrialScreen,
  TrialNotAvailableModal,
  PaymentGatewayModal,
  UpgradeDowngradeScreen,
  CancelSubscriptionScreen,
  CancellationConfirmedScreen,
  RenewalGracePeriodScreen,
  BackOnFreeScreen,
  ReactivatePlanScreen,
  InvoicesHistoryScreen,
  InvoiceDetailScreen,
  PaymentSuccessScreen,
  PaymentFailedScreen,
  AccountScreen,
  DeleteAccountScreen,
  ConfirmDeletionScreen,
  AccountDeletedScreen,
  HelpSupportScreen,
  ContactSupportScreen,
  PoliciesScreen,
  AboutUsScreen,
} from '../screens/mainScreens/menuScreens';
import {
  useAppDispatch,
  useAppSelector,
  clearDeletionState,
} from '../redux';
import { signOut, clearSessionLocally } from '../services/sessionManager';

const Stack = createNativeStackNavigator<RootStackParamList>();

export interface RootNavigatorProps {
  initialRouteName?: keyof RootStackParamList;
  authInitialRouteName?: keyof AuthStackParamList;
  initialMemberId?: string;
}

const RootNavigator: React.FC<RootNavigatorProps> = ({
  initialRouteName = 'Home',
  authInitialRouteName = 'Onboarding',
  initialMemberId,
}) => {
  const dispatch = useAppDispatch();
  const authUser = useAppSelector((state) => state.auth?.user);

  // Account deletion already ended the session on the server; only local cleanup is needed.
  const performLocalSessionReset = clearSessionLocally;
  return (
    <Stack.Navigator
      initialRouteName={initialRouteName}
      screenOptions={{
        headerShown: false,
        // iOS: fade between screens for a smooth, flicker-free transition.
        animation: Platform.OS === 'ios' ? 'fade' : 'default',
      }}
    >
      <Stack.Screen name="Auth">
        {(props) => (
          <AuthNavigator {...props} initialRouteName={authInitialRouteName} />
        )}
      </Stack.Screen>
      <Stack.Screen name="Profile">
        {(props) => (
          <ProfileNavigator
            {...props}
            initialMemberId={initialMemberId}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Home">
        {(props) => (
          <MainTabScreen
            initialTab={props.route.params?.initialTab || 'home'}
            tabRequestId={props.route.params?.tabRequestId}
            navigation={props.navigation}
            onProfilePress={() =>
              props.navigation.navigate('MyProfile')
            }
            onOpenBrief={(timeframe) =>
              props.navigation.navigate('YourBrief', {
                initialTimeframe: timeframe || 'today',
              })
            }
            onOpenNeedsAttention={() =>
              props.navigation.navigate('NeedsAttention')
            }
            onNotificationsPress={() =>
              props.navigation.navigate('Notifications')
            }
            onSearchPress={() =>
              props.navigation.navigate('Search')
            }
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Search">
        {(props) => (
          <SearchScreen
            onBack={() => props.navigation.goBack()}
            onProfilePress={() => props.navigation.navigate('MyProfile')}
            onNotificationsPress={() => props.navigation.navigate('Notifications')}
            onCompassPress={() => props.navigation.navigate('Home')}
            onSelectMember={(member) =>
              props.navigation.navigate('MemberProfile', {
                memberId: member.id,
                memberName: member.name,
              })
            }
            onSelectEvent={() =>
              props.navigation.navigate('Home', { initialTab: 'calendar' })
            }
            onSelectTask={() =>
              props.navigation.navigate('Tasks')
            }
            onSelectDocument={(doc) =>
              props.navigation.navigate('VaultItemDetail', { itemId: doc.id })
            }
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="YourBrief">
        {(props) => (
          <YourBriefScreen
            initialTimeframe={props.route.params?.initialTimeframe}
            forceLoading={props.route.params?.forceLoading}
            isEmpty={props.route.params?.isEmpty}
            onBack={() => props.navigation.goBack()}
            // Back to the app's own Home with the Calendar / Tasks tab open (popTo reuses the
            // Home already under this screen instead of stacking another copy of it).
            onOpenCalendar={() =>
              props.navigation.popTo('Home', { initialTab: 'calendar', tabRequestId: Date.now() })
            }
            onOpenTasks={() =>
              props.navigation.popTo('Home', { initialTab: 'tasks', tabRequestId: Date.now() })
            }
            onOpenVaultItem={(item) =>
              props.navigation.navigate('VaultItemDetail', { item })
            }
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="NeedsAttention">
        {(props) => (
          <NeedsAttentionScreen
            initialFilter={props.route.params?.initialFilter}
            onBack={() => props.navigation.goBack()}
            onItemPress={(item) => {
              const src = String(item.source || '').toUpperCase();
              const targetId = item.rawId || item.taskId || item.id;
              if (src === 'VAULT') {
                if (item.vaultItem) {
                  props.navigation.navigate('VaultItemDetail', { item: item.vaultItem });
                } else if (targetId) {
                  props.navigation.navigate('VaultItemDetail', { itemId: targetId });
                } else {
                  props.navigation.navigate('VaultDocuments');
                }
              } else if (src === 'LIFE_PROFILE' || item.category === 'renewals') {
                props.navigation.navigate('VaultDocuments');
              } else if (
                src === 'IMPORTANT_DATE' ||
                item.category === 'important_dates'
              ) {
                props.navigation.navigate('Home', { initialTab: 'calendar' });
              } else {
                props.navigation.navigate('Tasks');
              }
            }}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Reminders">
        {(props) => (
          <RemindersScreen
            initialStatus={props.route.params?.initialStatus}
            onBack={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Notifications">
        {(props) => (
          <NotificationsScreen
            isEmpty={props.route.params?.isEmpty}
            initialFilter={props.route.params?.initialFilter}
            onBack={() => props.navigation.goBack()}
            onOpenPreferences={() => props.navigation.navigate('NotificationPreferences')}
            onItemPress={(item) => {
              const pulse = pulseParamsFromNotification(item.type, item.data);
              if (pulse) {
                props.navigation.navigate('FamilyPulse', { ...pulse, launchId: Date.now() });
              } else if (item.category === 'tasks') {
                props.navigation.navigate('Tasks');
              } else if (item.category === 'renewals') {
                props.navigation.navigate('VaultDocuments');
              } else if (item.category === 'brief') {
                props.navigation.navigate('YourBrief');
              } else if (
                item.category === 'family' &&
                item.actionType === 'join_request'
              ) {
                props.navigation.navigate('JoinRequests');
              } else if (item.category === 'family') {
                props.navigation.navigate('Members');
              } else {
                props.navigation.navigate('Home');
              }
            }}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Tasks">
        {(props) => (
          <MainTabScreen
            initialTab="tasks"
            navigation={props.navigation}
            onProfilePress={() =>
              props.navigation.navigate('MyProfile')
            }
            onOpenBrief={(timeframe) =>
              props.navigation.navigate('YourBrief', {
                initialTimeframe: timeframe || 'today',
              })
            }
            onOpenNeedsAttention={() =>
              props.navigation.navigate('NeedsAttention')
            }
            onNotificationsPress={() =>
              props.navigation.navigate('Notifications')
            }
            onSearchPress={() =>
              props.navigation.navigate('Search')
            }
          />
        )}
      </Stack.Screen>
      {/* Family Hub lives on the stack (not a native Modal) so Hub → Members →
          child profile are plain pushes with no flicker. Slides up like before. */}
      <Stack.Screen
        name="FamilyHub"
        component={FamilyHubScreen}
        options={{ animation: 'slide_from_bottom' }}
      />
      <Stack.Screen name="FamilyPulse" component={FamilyPulseScreen} />
      <Stack.Screen name="Members">
        {(props) => (
          <MembersScreen
            {...props}
            // Back returns to wherever Members was opened from (e.g. Family Hub).
            onBack={() =>
              props.navigation.canGoBack()
                ? props.navigation.goBack()
                : props.navigation.navigate('Home')
            }
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="JoinRequests">
        {(props) => (
          <JoinRequestsScreen
            {...props}
            onBack={() => props.navigation.popTo('Members')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="InviteAdult">
        {(props) => (
          <InviteAdultScreen
            {...props}
            onBack={() => props.navigation.popTo('Members')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="InvitationSent">
        {(props) => (
          <InvitationSentScreen
            {...props}
            onBack={() => props.navigation.popTo('Members')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="AddChild">
        {(props) => (
          <AddChildScreen
            {...props}
            onBack={() => props.navigation.popTo('Members')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="ChangeRole">
        {(props) => (
          <ChangeRoleScreen
            {...props}
            onBack={() => props.navigation.popTo('Members')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="FamilyActionConfirmation">
        {(props) => (
          <FamilyActionConfirmationScreen
            {...props}
            onBack={() => props.navigation.popTo('Members')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="TransferOwnership">
        {(props) => (
          <TransferOwnershipScreen
            {...props}
            onBack={() => props.navigation.popTo('Members')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="DeleteFamily">
        {(props) => (
          <DeleteFamilyScreen
            {...props}
            onBack={() => props.navigation.popTo('Members')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Staff">
        {(props) => (
          <StaffScreen
            {...props}
            onBack={() => props.navigation.popTo('Members')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="AddStaff">
        {(props) => (
          <AddStaffScreen
            {...props}
            onBack={() => props.navigation.navigate('Staff')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="MemberProfile">
        {(props) => {
          const memberId = props.route.params?.memberId;
          const memberName = props.route.params?.memberName || 'Member';
          const isHealthConsentGranted = props.route.params?.isHealthConsentGranted || false;
          return (
            <MemberProfileScreen
              isHealthConsentGranted={isHealthConsentGranted}
              onBack={() => {
                if (props.navigation.canGoBack()) {
                  props.navigation.goBack();
                } else {
                  props.navigation.navigate('Members');
                }
              }}
              onEditProfile={() => {
                props.navigation.navigate('MemberPersonalInfo', { memberId, memberName });
              }}
              onNavigateSection={(sectionKey) => {
                switch (sectionKey) {
                  case 'A':
                    props.navigation.navigate('MemberPersonalInfo', { memberId, memberName });
                    break;
                  case 'B':
                    props.navigation.navigate('MemberEducation', { memberId, memberName });
                    break;
                  case 'C':
                    props.navigation.navigate('MemberImportantDocuments', { memberId, memberName });
                    break;
                  case 'D':
                    if (isHealthConsentGranted) {
                      props.navigation.navigate('MemberHealthProfile', { memberId, memberName });
                    } else {
                      props.navigation.navigate('SensitiveDataConsent', { memberId, memberName });
                    }
                    break;
                  case 'E':
                    props.navigation.navigate('MemberVaccination', { memberId, memberName });
                    break;
                  case 'F':
                    props.navigation.navigate('MemberInterestsActivities', { memberId, memberName });
                    break;
                }
              }}
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="SensitiveDataConsent">
        {(props) => {
          const memberId = props.route.params?.memberId;
          const memberName = props.route.params?.memberName || 'Member';
          return (
            <SensitiveDataConsentScreen
              {...props}
              memberId={memberId}
              memberName={memberName}
              onPrivacyNoticePress={() => props.navigation.navigate('PrivacyNotice')}
              onClose={() => {
                if (props.navigation.canGoBack()) {
                  props.navigation.goBack();
                } else {
                  props.navigation.navigate('MemberProfile', { memberId, memberName });
                }
              }}
              onAgree={() => {
                props.navigation.navigate('MemberHealthProfile', { memberId, memberName });
              }}
              onNotNow={() => {
                if (props.navigation.canGoBack()) {
                  props.navigation.goBack();
                } else {
                  props.navigation.navigate('MemberProfile', { memberId, memberName });
                }
              }}
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="MemberPersonalInfo">
        {(props) => {
          const memberName = props.route.params?.memberName || 'Member';
          return (
            <PersonalInfoSectionScreen
              memberName={memberName}
              onBack={() => {
                if (props.navigation.canGoBack()) {
                  props.navigation.goBack();
                } else {
                  props.navigation.navigate('MemberProfile', { memberName });
                }
              }}
              onSave={() => props.navigation.navigate('MemberProfile', { memberName })}
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="MemberEducation">
        {(props) => {
          const memberName = props.route.params?.memberName || 'Member';
          const isAdult = props.route.params?.isAdult || false;
          return (
            <EducationSectionScreen
              memberName={memberName}
              isAdult={isAdult}
              onBack={() => {
                if (props.navigation.canGoBack()) {
                  props.navigation.goBack();
                } else {
                  props.navigation.navigate('MemberProfile', { memberName });
                }
              }}
              onSave={() => props.navigation.navigate('MemberProfile', { memberName })}
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="MemberImportantDocuments">
        {(props) => {
          const memberName = props.route.params?.memberName || 'Member';
          return (
            <ImportantDocumentsSectionScreen
              memberName={memberName}
              onBack={() => {
                if (props.navigation.canGoBack()) {
                  props.navigation.goBack();
                } else {
                  props.navigation.navigate('MemberProfile', { memberName });
                }
              }}
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="MemberHealthProfile">
        {(props) => {
          const memberName = props.route.params?.memberName || 'Member';
          return (
            <HealthProfileSectionScreen
              memberName={memberName}
              onBack={() => {
                if (props.navigation.canGoBack()) {
                  props.navigation.goBack();
                } else {
                  props.navigation.navigate('MemberProfile', { memberName, isHealthConsentGranted: true });
                }
              }}
              onSave={() => props.navigation.navigate('MemberProfile', { memberName, isHealthConsentGranted: true })}
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="MemberVaccination">
        {(props) => {
          const memberName = props.route.params?.memberName || 'Member';
          return (
            <VaccinationSectionScreen
              memberName={memberName}
              onBack={() => {
                if (props.navigation.canGoBack()) {
                  props.navigation.goBack();
                } else {
                  props.navigation.navigate('MemberProfile', { memberName });
                }
              }}
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="MemberInterestsActivities">
        {(props) => {
          const memberName = props.route.params?.memberName || 'Member';
          return (
            <InterestsActivitiesSectionScreen
              memberName={memberName}
              onBack={() => {
                if (props.navigation.canGoBack()) {
                  props.navigation.goBack();
                } else {
                  props.navigation.navigate('MemberProfile', { memberName });
                }
              }}
              onSave={() =>
                props.navigation.navigate('MemberProfileComplete', { memberName })
              }
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="MemberProfileComplete">
        {(props) => {
          const memberName = props.route.params?.memberName || 'Member';
          return (
            <ProfileCompleteScreen
              memberName={memberName}
              nextMemberName="Anaya"
              onDone={() => props.navigation.popTo('Members')}
              onSetupNextMember={() =>
                props.navigation.navigate('MemberProfile', { memberName: 'Anaya' })
              }
            />
          );
        }}
      </Stack.Screen>
      <Stack.Screen name="FamilyVault">
        {(props) => (
          <FamilyVaultScreen
            onBack={() => {
              if (props.navigation.canGoBack()) {
                props.navigation.goBack();
              } else {
                props.navigation.navigate('Home');
              }
            }}
            onViewAlert={(item) =>
              item && props.navigation.navigate('VaultItemDetail', { item })
            }
            onNavigateToCategory={(cat) => {
              if (cat === 'documents') props.navigation.navigate('VaultDocuments');
              else if (cat === 'insurance') props.navigation.navigate('VaultInsurance');
              else if (cat === 'warranties') props.navigation.navigate('VaultWarranties');
              else if (cat === 'assets') props.navigation.navigate('VaultHomeAssets');
              else if (cat === 'contacts') props.navigation.navigate('VaultImportantContacts');
              else if (cat === 'scans') props.navigation.navigate('VaultScans');
              else props.navigation.navigate('VaultDocuments');
            }}
            onSelectItem={(item) => props.navigation.navigate('VaultItemDetail', { item })}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="VaultDocuments">
        {(props) => (
          <DocumentsRenewalsScreen
            onBack={() => props.navigation.goBack()}
            onSelectDoc={(item) => props.navigation.navigate('VaultItemDetail', { item })}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="VaultInsurance">
        {(props) => (
          <InsuranceVaultScreen
            onBack={() => props.navigation.goBack()}
            onSelectPolicy={(item) => props.navigation.navigate('VaultItemDetail', { item })}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="VaultWarranties">
        {(props) => (
          <WarrantiesBillsScreen
            onBack={() => props.navigation.goBack()}
            onSelectItem={(item) => props.navigation.navigate('VaultItemDetail', { item })}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="VaultHomeAssets">
        {(props) => (
          <HomeAssetsScreen
            onBack={() => props.navigation.goBack()}
            onSelectAsset={(item) => props.navigation.navigate('VaultItemDetail', { item })}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="VaultImportantContacts">
        {(props) => (
          <ImportantContactsScreen
            onBack={() => props.navigation.goBack()}
            onSelectContact={(item) => props.navigation.navigate('VaultItemDetail', { item })}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="VaultScans">
        {(props) => (
          <ScansUploadsScreen
            onBack={() => props.navigation.goBack()}
            onSelectScan={(item) => props.navigation.navigate('VaultItemDetail', { item })}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="VaultItemDetail">
        {(props) => (
          <VaultItemDetailScreen
            {...props}
            onBack={() => props.navigation.goBack()}
            onSelectItem={(item) => props.navigation.push('VaultItemDetail', { item })}
            onEditLifeProfileDoc={(args) => props.navigation.navigate('VaultDocumentEdit', args)}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="VaultDocumentEdit">
        {(props) => (
          <ImportantDocumentsScreen
            memberId={props.route.params.memberId}
            initialEditDocument={props.route.params.document}
            onBack={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="MyProfile">
        {(props) => (
          <MyProfileScreen
            onBack={() => props.navigation.goBack()}
            onEdit={() => props.navigation.navigate('EditProfile')}
            onEditField={(field) => {
              if (field === 'name' || field === 'dob' || field === 'relationship') {
                props.navigation.navigate('EditProfile', { focusField: field });
              }
            }}
            onOpenLifeProfile={(memberId) =>
              props.navigation.navigate('Profile', {
                screen: 'MyLifeProfile',
                params: memberId ? { memberId } : undefined,
              })
            }
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="EditProfile">
        {(props) => (
          <EditProfileScreen
            focusField={props.route.params?.focusField}
            onBack={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="NotificationPreferences">
        {(props) => (
          <NotificationPreferencesScreen
            onBack={() => props.navigation.goBack()}
            onOpenPrivacyConsent={() => props.navigation.navigate('PrivacyConsent')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="PrivacyConsent">
        {(props) => (
          <PrivacyConsentScreen
            onBack={() => props.navigation.goBack()}
            onConsentLedger={() => props.navigation.navigate('ConsentLedger')}
            onPrivacyNotice={() => props.navigation.navigate('PrivacyNotice')}
            onDataRequests={() => props.navigation.navigate('DataRequests')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="ConsentLedger">
        {(props) => (
          <ConsentLedgerScreen
            onBack={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="PrivacyNotice">
        {(props) => (
          <PrivacyNoticeScreen
            onBack={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="DataRequests">
        {(props) => (
          <DataRequestsScreen
            onBack={() => props.navigation.goBack()}
            onDeleteAccount={() => props.navigation.navigate('DeleteAccount')}
            onRequestDetail={(requestId) =>
              props.navigation.navigate('RequestStatus', { requestId })
            }
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="RequestStatus">
        {(props) => (
          <RequestStatusScreen
            onBack={() => props.navigation.goBack()}
            requestId={props.route.params?.requestId}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Security">
        {(props) => (
          <SecurityScreen
            onBack={() => props.navigation.goBack()}
            onUnlockMethodPress={() => props.navigation.navigate('UnlockMethod')}
            onDevicesSessionsPress={() => props.navigation.navigate('DevicesSessions')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="DevicesSessions">
        {(props) => (
          <DevicesSessionsScreen
            onBack={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="UnlockMethod">
        {(props) => (
          <UnlockMethodScreen
            onBack={() => props.navigation.goBack()}
            onSave={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Subscription">
        {(props) => (
          <ComingSoonScreen
            title="Subscription"
            featureName="HosynQ Premium"
            description="Flexible family plans and subscription management are coming soon."
            icon="award"
            onBack={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="PlansTrial">
        {(props) => (
          <PlansTrialScreen
            onBack={() => props.navigation.goBack()}
            onStartFreeTrial={() => props.navigation.navigate('StartFreeTrial')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="StartFreeTrial">
        {(props) => (
          <StartFreeTrialScreen
            onBack={() => props.navigation.goBack()}
            onStartTrial={() => props.navigation.navigate('PaymentSuccess')}
            onNotNow={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="TrialNotAvailable">
        {(props) => (
          <TrialNotAvailableModal
            onBack={() => props.navigation.goBack()}
            onSeePlans={() => props.navigation.navigate('PlansTrial')}
            onStayOnFree={() => props.navigation.navigate('Home')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="PaymentGateway">
        {(props) => (
          <PaymentGatewayModal
            visible={true}
            onClose={() => props.navigation.goBack()}
            onSelectMethod={() => props.navigation.navigate('PaymentSuccess')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="UpgradeDowngrade">
        {(props) => (
          <UpgradeDowngradeScreen
            onBack={() => props.navigation.goBack()}
            onConfirmPlanChange={(plan) => {
              if (plan === 'free') {
                props.navigation.navigate('BackOnFree');
              } else {
                props.navigation.navigate('Subscription');
              }
            }}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="CancelSubscription">
        {(props) => (
          <CancelSubscriptionScreen
            onBack={() => props.navigation.goBack()}
            onConfirmCancel={() => props.navigation.navigate('CancellationConfirmed')}
            onKeepPremium={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="CancellationConfirmed">
        {(props) => (
          <CancellationConfirmedScreen
            onDone={() => props.navigation.navigate('Home')}
            onReactivate={() => props.navigation.navigate('ReactivatePlan')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="RenewalGracePeriod">
        {(props) => (
          <RenewalGracePeriodScreen
            onBack={() => props.navigation.goBack()}
            onRetryPayment={() => props.navigation.navigate('PaymentSuccess')}
            onChangePaymentMethod={() => props.navigation.navigate('PlansTrial')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="BackOnFree">
        {(props) => (
          <BackOnFreeScreen
            onBack={() => props.navigation.goBack()}
            onReactivate={() => props.navigation.navigate('ReactivatePlan')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="ReactivatePlan">
        {(props) => (
          <ReactivatePlanScreen
            onBack={() => props.navigation.goBack()}
            onReactivate={() => props.navigation.navigate('PaymentSuccess')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="InvoicesHistory">
        {(props) => (
          <InvoicesHistoryScreen
            onBack={() => props.navigation.goBack()}
            onSelectInvoice={(invoiceId) =>
              props.navigation.navigate('InvoiceDetail', { invoiceId })
            }
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="InvoiceDetail">
        {(props) => (
          <InvoiceDetailScreen
            onBack={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="PaymentSuccess">
        {(props) => (
          <PaymentSuccessScreen
            onDone={() => props.navigation.navigate('Subscription')}
            onViewReceipt={() => props.navigation.navigate('InvoiceDetail')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="PaymentFailed">
        {(props) => (
          <PaymentFailedScreen
            reason={props.route.params?.reason}
            onTryAgain={() => props.navigation.navigate('PaymentGateway')}
            onUseAnotherMethod={() => props.navigation.navigate('PaymentGateway')}
            onNotNow={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Account">
        {(props) => (
          <AccountScreen
            onBack={() => props.navigation.goBack()}
            onSelectFamily={() => {
              if (authUser?.family) {
                props.navigation.navigate('Members');
              } else {
                props.navigation.navigate('Home');
              }
            }}
            onDeleteAccount={() => {
              dispatch(clearDeletionState());
              props.navigation.navigate('DeleteAccount');
            }}
            onLogout={(options) => signOut(options)}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="DeleteAccount">
        {(props) => (
          <DeleteAccountScreen
            onBack={() => props.navigation.goBack()}
            onTransferOwnership={() =>
              props.navigation.navigate('TransferOwnership')
            }
            onDeleteFamily={() => props.navigation.navigate('DeleteFamily')}
            onDeletionStarted={(challenge) =>
              props.navigation.navigate('ConfirmDeletion', {
                method: challenge.method,
                sentTo: challenge.sentTo,
                expiresInMinutes: challenge.expiresInMinutes,
                devCode: challenge.code,
              })
            }
            onKeepAccount={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="ConfirmDeletion">
        {(props) => (
          <ConfirmDeletionScreen
            method={props.route.params?.method}
            sentTo={props.route.params?.sentTo}
            devCode={props.route.params?.devCode}
            onBack={() => props.navigation.goBack()}
            onDeletionConfirmed={async (res) => {
              await performLocalSessionReset();
              props.navigation.reset({
                index: 0,
                routes: [
                  {
                    name: 'AccountDeleted',
                    params: {
                      deletionScheduledFor: res?.deletionScheduledFor,
                      gracePeriodDays: 30,
                    },
                  },
                ],
              });
            }}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="AccountDeleted">
        {(props) => (
          <AccountDeletedScreen
            deletionScheduledFor={props.route.params?.deletionScheduledFor}
            gracePeriodDays={props.route.params?.gracePeriodDays}
            onBackToWelcome={async () => {
              await performLocalSessionReset();
              props.navigation.reset({
                index: 0,
                routes: [{ name: 'Auth', params: { screen: 'Onboarding' } }],
              });
            }}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="HelpSupport">
        {(props) => (
          <HelpSupportScreen
            onBack={() => props.navigation.goBack()}
            onContactSupport={() => props.navigation.navigate('ContactSupport')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="ContactSupport">
        {(props) => (
          <ContactSupportScreen
            onClose={() => props.navigation.goBack()}
            onSubmit={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Policies">
        {(props) => (
          <PoliciesScreen
            onBack={() => props.navigation.goBack()}
            onContactSupport={() => props.navigation.navigate('ContactSupport')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="AboutUs">
        {(props) => (
          <AboutUsScreen
            onBack={() => props.navigation.goBack()}
            onWriteToUs={() => props.navigation.navigate('ContactSupport')}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="ComingSoon">
        {(props) => (
          <ComingSoonScreen
            title={props.route.params?.title}
            featureName={props.route.params?.featureName}
            description={props.route.params?.description}
            icon={props.route.params?.icon}
            onBack={() => props.navigation.goBack()}
          />
        )}
      </Stack.Screen>
    </Stack.Navigator>
  );
};

export default RootNavigator;
