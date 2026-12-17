import React from 'react';
import { Platform } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import type {
  ProfileStackParamList,
  ProfileScreenProps,
  RootNavigationProp,
} from './types';

// Complete Profile Screens
import {
  MyLifeProfileScreen,
  CompleteProfileStep1Screen,
  PersonalInfoDetailsScreen,
  CompleteProfileStep2Screen,
  AddPassportScreen,
  CompleteProfileStep3Screen,
  CompleteProfileStep4Screen,
  CompleteProfileStep5Screen,
  DocumentDetailRemindersScreen,
  SeniorMedicineScheduleScreen,
  AddMedicineScreen,
  WhenToTakeMedicineScreen,
  MedicineDetailsScreen,
  VaccinationScreen,
  AddVaccineScreen,
  ChildGrowthScreen,
  AddMeasurementScreen,
  ChildMilestonesScreen,
  AddMilestoneScreen,
  VaccineDetailScreen,
  InterestsDetailsScreen,
  LifeMilestoneDetailScreen,
} from '../screens/completeProfileScreens';
import { useAppSelector } from '../redux';
import { formatDisplayDateFromIso } from '../screens/completeProfileScreens/importantDocmentsScreens/documentPayloadUtils';
import LifeProfileIntroScreen from '../screens/familyConnectionCreateScreens/joinFamilayScreens/LifeProfileIntroScreen';
import { useOwnMemberId } from '../screens/completeProfileScreens/innerScreens/useLifeProfileIdentity';

/**
 * Back to the member's Life Profile that is already open below (React Navigation 7's
 * `navigate` would push a second copy, and Back would then loop into the section again).
 * Added on top only if it isn't in the stack.
 */
const backToLifeProfile = (navigation: any, memberId?: string) =>
  navigation.popTo('MyLifeProfile', memberId ? { memberId } : undefined);

/** Leave the Profile stack for Home, so no Life Profile screen stays mounted behind it. */
const leaveToHome = (rootNav: RootNavigationProp) => rootNav.popTo('Home');

const Stack = createNativeStackNavigator<ProfileStackParamList>();

// --- Screen Wrappers connecting Navigation & Props ---

const LifeProfileIntroWrapper: React.FC<
  ProfileScreenProps<'LifeProfileIntro'>
> = ({ navigation, route }) => {
  const memberId = route.params?.memberId;
  return (
    <LifeProfileIntroScreen
      completedSections={0}
      totalSections={6}
      onStartPersonalInformation={() => {
        navigation.navigate('Step1', { memberId, initialMode: 'input' });
      }}
      onDoThisLater={() => {
        backToLifeProfile(navigation, memberId);
      }}
      onSectionPress={(sectionId) => {
        if (sectionId === 'personal') {
          navigation.navigate('Step1', { memberId, initialMode: 'input' });
        } else {
          backToLifeProfile(navigation, memberId);
        }
      }}
    />
  );
};

const MyLifeProfileWrapper: React.FC<ProfileScreenProps<'MyLifeProfile'>> = ({
  navigation,
  route,
}) => {
  const rootNav = useNavigation<RootNavigationProp>();
  const ownMemberId = useOwnMemberId();
  const lifeProfileFull = useAppSelector((state) => state.lifeProfile?.full);

  // The member whose profile this is: the route's (e.g. a child the owner opened), else mine.
  // Never the profile left in the store, which may be someone else's.
  const memberId = route.params?.memberId || ownMemberId;
  const fullMemberId =
    (lifeProfileFull as any)?.member?.memberId || (lifeProfileFull as any)?.data?.member?.memberId;

  return (
    <MyLifeProfileScreen
      // Only an explicit route memberId is passed: the Redux fallbacks above may
      // still hold another member's (e.g. a child's) profile from a previous visit.
      memberId={route.params?.memberId}
      onBack={() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          leaveToHome(rootNav);
        }
      }}
      onGoToDashboard={() => {
        leaveToHome(rootNav);
      }}
      onSectionPress={(sectionId) => {
        const stepMap: Record<string, keyof ProfileStackParamList> = {
          personal: 'Step1',
          documents: 'Step2',
          health: 'Step3',
          vaccination: 'Step4',
          interests: 'Step5',
        };
        const target = stepMap[sectionId];
        if (target) {
          if (target === 'Step1') {
            navigation.navigate('Step1', { memberId, initialMode: 'details' });
          } else if (target === 'Step3') {
            // Only this member's health data decides details vs. form.
            const healthData =
              !fullMemberId || fullMemberId === memberId
                ? (lifeProfileFull as any)?.health || (lifeProfileFull as any)?.data?.health
                : null;
            const hasHealthData = !!(
              healthData?.primaryDoctor ||
              healthData?.doctorPhone ||
              healthData?.clinicName ||
              healthData?.allergies?.length ||
              healthData?.medicalConditions?.length
            );
            navigation.navigate('Step3', {
              memberId,
              initialMode: hasHealthData ? 'details' : 'input',
            });
          } else {
            navigation.navigate(target as any, { memberId });
          }
        }
      }}
    />
  );
};

const Step1Wrapper: React.FC<ProfileScreenProps<'Step1'>> = ({
  navigation,
  route,
}) => {
  const ownMemberId = useOwnMemberId();
  const memberId = route.params?.memberId || ownMemberId;

  return (
    <CompleteProfileStep1Screen
      memberId={memberId}
      initialData={route.params?.initialData}
      initialMode={route.params?.initialMode}
      onBack={() => {
        backToLifeProfile(navigation, memberId);
      }}
      onContinue={() => {
        backToLifeProfile(navigation, memberId);
      }}
    />
  );
};

const PersonalInfoDetailsWrapper: React.FC<
  ProfileScreenProps<'PersonalInfoDetails'>
> = ({ navigation, route }) => {
  const ownMemberId = useOwnMemberId();
  const memberId = route.params?.memberId || ownMemberId;

  return (
    <PersonalInfoDetailsScreen
      memberId={memberId}
      data={route.params?.data}
      onBack={() => backToLifeProfile(navigation, memberId)}
      onEditPress={() => navigation.navigate('Step1', { memberId, initialMode: 'input' })}
      onSave={() => backToLifeProfile(navigation, memberId)}
    />
  );
};

const Step2Wrapper: React.FC<ProfileScreenProps<'Step2'>> = ({
  navigation,
  route,
}) => (
  <CompleteProfileStep2Screen
    memberId={route.params?.memberId}
    initialData={route.params?.initialData}
    onBack={() => navigation.goBack()}
    onContinue={() => {
      backToLifeProfile(navigation, route.params?.memberId);
    }}
  />
);

const AddPassportWrapper: React.FC<ProfileScreenProps<'AddPassport'>> = ({
  navigation,
}) => (
  <AddPassportScreen
    onClose={() => navigation.goBack()}
    onSaveSuccess={() => {
      navigation.navigate('DocumentDetailReminders', { documentId: 'passport' });
    }}
  />
);

const DocumentDetailRemindersWrapper: React.FC<
  ProfileScreenProps<'DocumentDetailReminders'>
> = ({ navigation, route }) => {
  const documentId = route.params?.documentId;
  const user = useAppSelector((state: any) => state.auth?.user || state.emailAuth?.user);
  const lifeProfileDocuments = useAppSelector((state: any) => state.lifeProfile?.documents);
  const lifeProfileFull = useAppSelector((state: any) => state.lifeProfile?.full);
  const documentsData = lifeProfileDocuments?.data || lifeProfileDocuments;
  const rawDocs: any[] =
    (Array.isArray(documentsData) ? documentsData : null) ||
    (Array.isArray(documentsData?.documents) ? documentsData.documents : null) ||
    (Array.isArray(lifeProfileFull?.data?.documents) ? lifeProfileFull.data.documents : null) ||
    [];
  const currentDoc =
    (documentId ? rawDocs.find((d: any) => d.id === documentId) : null) ||
    rawDocs.find((d: any) => d.type === 'PASSPORT');
  const userName = user?.name || user?.fullName || 'User';

  const docLast4 = currentDoc?.last4 || (currentDoc?.number ? currentDoc.number.slice(-4) : '');
  const maskedNumber = docLast4 ? `•••• •••• ${docLast4}` : '•••• •••• ----';
  const issuedStr = currentDoc?.issuedOn
    ? `${formatDisplayDateFromIso(currentDoc.issuedOn)}${currentDoc.issuedAt ? ` · ${currentDoc.issuedAt}` : ''}`
    : '—';
  const expiryStr = currentDoc?.expiresOn ? formatDisplayDateFromIso(currentDoc.expiresOn) : '—';
  const ownerName = currentDoc?.nameOnDocument || userName;
  const fileName = ownerName ? `Passport_${ownerName.replace(/\s+/g, '_')}.pdf` : `Passport_${userName}.pdf`;

  return (
    <DocumentDetailRemindersScreen
      documentTitle="Passport"
      userName={userName}
      fileName={fileName}
      fileDetails={currentDoc?.scanId ? '1 page · Added' : 'Added'}
      documentNumber={maskedNumber}
      issuedDate={issuedStr}
      expiryDate={expiryStr}
      remindAssignees={ownerName}
      buttonTitle="Edit"
      onBack={() => navigation.goBack()}
      onEditPress={() => navigation.goBack()}
      onSave={() => navigation.goBack()}
    />
  );
};

const SeniorMedicineScheduleWrapper: React.FC<
  ProfileScreenProps<'SeniorMedicineSchedule'>
> = ({ navigation, route }) => (
  <SeniorMedicineScheduleScreen
    onBack={() => navigation.goBack()}
    onAddMedicine={() =>
      navigation.navigate('AddMedicine', {
        memberId: route.params?.memberId,
      })
    }
  />
);

const AddMedicineWrapper: React.FC<ProfileScreenProps<'AddMedicine'>> = ({
  navigation,
  route,
}) => (
  <AddMedicineScreen
    memberId={route.params?.memberId}
    onClose={() => navigation.goBack()}
    onNext={(data) =>
      navigation.navigate('WhenToTakeMedicine', {
        medicineId: (data as any)?.medicineId,
        medicineName: data.name,
        memberId: route.params?.memberId,
      })
    }
  />
);

const WhenToTakeMedicineWrapper: React.FC<
  ProfileScreenProps<'WhenToTakeMedicine'>
> = ({ navigation, route }) => (
  <WhenToTakeMedicineScreen
    medicineId={route.params?.medicineId}
    medicineName={route.params?.medicineName}
    memberId={route.params?.memberId}
    onBack={() => navigation.goBack()}
    onSave={() => {
      // Return to HealthProfileDetailsScreen
      navigation.pop(2);
    }}
  />
);

const MedicineDetailsWrapper: React.FC<
  ProfileScreenProps<'MedicineDetails'>
> = ({ navigation, route }) => (
  <MedicineDetailsScreen
    medicineId={route.params?.medicineId || ''}
    medicineName={route.params?.medicineName}
    memberId={route.params?.memberId}
    onBack={() => navigation.goBack()}
    onDeleteSuccess={() => navigation.goBack()}
  />
);

const VaccinationWrapper: React.FC<ProfileScreenProps<'Vaccination'>> = ({
  navigation,
  route,
}) => (
  <VaccinationScreen
    memberId={route.params?.memberId}
    initialTab={route.params?.initialTab}
    onBack={() => navigation.goBack()}
    onAddVaccineRecord={() =>
      navigation.navigate('AddVaccine', {
        memberId: route.params?.memberId,
      })
    }
    onAddMeasurement={() =>
      navigation.navigate('AddMeasurement', {
        memberId: route.params?.memberId,
      })
    }
    onAddMilestone={() =>
      navigation.navigate('AddMilestone', {
        memberId: route.params?.memberId,
      })
    }
    onVaccinePress={(vaccine) =>
      navigation.navigate('VaccineDetail', {
        memberId: route.params?.memberId,
        vaccine: (vaccine as any)?.raw || vaccine,
        vaccineId: (vaccine as any)?.id || (vaccine as any)?._id || (vaccine as any)?.raw?.id,
      })
    }
    onMilestonePress={(milestone) =>
      navigation.navigate('LifeMilestoneDetail', {
        memberId: route.params?.memberId,
        milestone: milestone.raw,
      })
    }
  />
);

const LifeMilestoneDetailWrapper: React.FC<ProfileScreenProps<'LifeMilestoneDetail'>> = ({
  navigation,
  route,
}) => (
  <LifeMilestoneDetailScreen
    memberId={route.params?.memberId}
    milestone={route.params?.milestone}
    onBack={() => navigation.goBack()}
    onDeleted={() => navigation.goBack()}
  />
);

const VaccineDetailWrapper: React.FC<
  ProfileScreenProps<'VaccineDetail'>
> = ({ navigation, route }) => {
  // Counts returns to this screen, so the detail reloads after Edit saves.
  const [reloadKey, setReloadKey] = React.useState(0);
  React.useEffect(() => {
    let leftScreen = false;
    const offBlur = navigation.addListener('blur', () => {
      leftScreen = true;
    });
    const offFocus = navigation.addListener('focus', () => {
      if (leftScreen) setReloadKey((k) => k + 1);
    });
    return () => {
      offBlur();
      offFocus();
    };
  }, [navigation]);
  return (
    <VaccineDetailScreen
      memberId={route.params?.memberId}
      vaccine={route.params?.vaccine}
      vaccineId={route.params?.vaccineId || (route.params?.vaccine as any)?.id || (route.params?.vaccine as any)?._id}
      childName={route.params?.childName}
      reloadKey={reloadKey}
      onBack={() => navigation.goBack()}
      onEditVaccine={(record) =>
        navigation.navigate('AddVaccine', {
          memberId: route.params?.memberId,
          initialData: record ?? route.params?.vaccine,
        })
      }
    />
  );
};

const AddVaccineWrapper: React.FC<ProfileScreenProps<'AddVaccine'>> = ({
  navigation,
  route,
}) => (
  <AddVaccineScreen
    memberId={route.params?.memberId}
    initialData={route.params?.initialData}
    onClose={() => navigation.goBack()}
    onSave={() => navigation.goBack()}
  />
);

const ChildGrowthWrapper: React.FC<ProfileScreenProps<'ChildGrowth'>> = ({
  navigation,
  route,
}) => (
  <ChildGrowthScreen
    memberId={route.params?.memberId}
    onBack={() => navigation.goBack()}
    onAddMeasurement={() =>
      navigation.navigate('AddMeasurement', {
        memberId: route.params?.memberId,
      })
    }
  />
);

const AddMeasurementWrapper: React.FC<
  ProfileScreenProps<'AddMeasurement'>
> = ({ navigation, route }) => (
  <AddMeasurementScreen
    memberId={route.params?.memberId}
    childName={route.params?.childName}
    onClose={() => navigation.goBack()}
    onSave={() => {
      // Back to where Add was opened (Growth tab or Child growth); both reload on focus.
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('Vaccination', {
          memberId: route.params?.memberId,
          initialTab: 'growth',
        });
      }
    }}
  />
);

const ChildMilestonesWrapper: React.FC<
  ProfileScreenProps<'ChildMilestones'>
> = ({ navigation, route }) => (
  <ChildMilestonesScreen
    memberId={route.params?.memberId}
    onBack={() => navigation.goBack()}
    onMilestonePress={(milestone) =>
      navigation.navigate('LifeMilestoneDetail', {
        memberId: route.params?.memberId,
        milestone: milestone.raw,
      })
    }
    onAddMilestone={() =>
      navigation.navigate('AddMilestone', {
        memberId: route.params?.memberId,
      })
    }
  />
);

const AddMilestoneWrapper: React.FC<ProfileScreenProps<'AddMilestone'>> = ({
  navigation,
  route,
}) => (
  <AddMilestoneScreen
    memberId={route.params?.memberId}
    childName={route.params?.childName}
    onClose={() => navigation.goBack()}
    onSave={() => {
      // Back to where Add was opened (Milestones tab or Child milestones); both reload on focus.
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('Vaccination', {
          memberId: route.params?.memberId,
          initialTab: 'milestones',
        });
      }
    }}
  />
);

const Step3Wrapper: React.FC<ProfileScreenProps<'Step3'>> = ({
  navigation,
  route,
}) => (
  <CompleteProfileStep3Screen
    memberId={route.params?.memberId}
    initialData={route.params?.initialData}
    initialMode={route.params?.initialMode}
    onBack={() => navigation.goBack()}
    onAddMedicine={() =>
      navigation.navigate('AddMedicine', {
        memberId: route.params?.memberId,
      })
    }
    onMedicinePress={(medicineId: string) => {
      navigation.navigate('MedicineDetails', {
        medicineId,
        memberId: route.params?.memberId,
      });
    }}
    onContinue={() => {
      backToLifeProfile(navigation, route.params?.memberId);
    }}
    onCheckupItemPress={() => {
    }}
  />
);

const Step4Wrapper: React.FC<ProfileScreenProps<'Step4'>> = ({
  navigation,
  route,
}) => (
  <CompleteProfileStep4Screen
    memberId={route.params?.memberId}
    initialData={route.params?.initialData}
    initialMode="details"
    onBack={() => navigation.goBack()}
    onAddVaccineRecord={() =>
      navigation.navigate('AddVaccine', {
        memberId: route.params?.memberId,
      })
    }
    onAddMeasurement={() =>
      navigation.navigate('AddMeasurement', {
        memberId: route.params?.memberId,
      })
    }
    onAddMilestone={() =>
      navigation.navigate('AddMilestone', {
        memberId: route.params?.memberId,
      })
    }
    onVaccinePress={(vaccine) =>
      navigation.navigate('VaccineDetail', {
        memberId: route.params?.memberId,
        vaccine: (vaccine as any)?.raw || vaccine,
        vaccineId: (vaccine as any)?.id || (vaccine as any)?._id || (vaccine as any)?.raw?.id,
      })
    }
    onMilestonePress={(milestone) =>
      navigation.navigate('LifeMilestoneDetail', {
        memberId: route.params?.memberId,
        milestone: milestone?.raw,
      })
    }
    onContinue={() => {
    }}
    onCheckupItemPress={() => {
    }}
  />
);

const Step5Wrapper: React.FC<ProfileScreenProps<'Step5'>> = ({
  navigation,
  route,
}) => {
  return (
    <CompleteProfileStep5Screen
      memberId={route.params?.memberId}
      initialMode={route.params?.initialMode}
      onBack={() => navigation.goBack()}
      onEnterHosynQ={() => backToLifeProfile(navigation, route.params?.memberId)}
    />
  );
};

const InterestsDetailsWrapper: React.FC<
  ProfileScreenProps<'InterestsDetails'>
> = ({ navigation, route }) => {
  return (
    <InterestsDetailsScreen
      memberId={route.params?.memberId}
      onBack={() => navigation.goBack()}
      onEditPress={() =>
        navigation.navigate('InterestsAndActivities', {
          memberId: route.params?.memberId,
        })
      }
    />
  );
};

const InterestsAndActivitiesWrapper: React.FC<
  ProfileScreenProps<'InterestsAndActivities'>
> = ({ navigation, route }) => {
  return (
    <CompleteProfileStep5Screen
      memberId={route.params?.memberId}
      initialMode="form"
      onBack={() => navigation.goBack()}
      onEnterHosynQ={() => backToLifeProfile(navigation, route.params?.memberId)}
    />
  );
};

// --- Profile Navigator ---

export interface ProfileNavigatorProps {
  initialMemberId?: string;
}

const ProfileNavigator: React.FC<ProfileNavigatorProps> = ({
  initialMemberId,
}) => {
  return (
    <Stack.Navigator
      initialRouteName="MyLifeProfile"
      screenOptions={{
        headerShown: false,
        animation: Platform.OS === 'ios' ? 'fade' : 'slide_from_right',
      }}
    >
      <Stack.Screen
        name="LifeProfileIntro"
        component={LifeProfileIntroWrapper}
        initialParams={initialMemberId ? { memberId: initialMemberId } : undefined}
      />
      <Stack.Screen
        name="MyLifeProfile"
        component={MyLifeProfileWrapper}
        initialParams={initialMemberId ? { memberId: initialMemberId } : undefined}
      />
      <Stack.Screen name="Step1" component={Step1Wrapper} />
      <Stack.Screen
        name="PersonalInfoDetails"
        component={PersonalInfoDetailsWrapper}
      />
      <Stack.Screen name="Step2" component={Step2Wrapper} />
      <Stack.Screen name="AddPassport" component={AddPassportWrapper} />
      <Stack.Screen
        name="DocumentDetailReminders"
        component={DocumentDetailRemindersWrapper}
      />
      <Stack.Screen name="Step3" component={Step3Wrapper} />
      <Stack.Screen
        name="SeniorMedicineSchedule"
        component={SeniorMedicineScheduleWrapper}
      />
      <Stack.Screen name="AddMedicine" component={AddMedicineWrapper} />
      <Stack.Screen
        name="WhenToTakeMedicine"
        component={WhenToTakeMedicineWrapper}
      />
      <Stack.Screen
        name="MedicineDetails"
        component={MedicineDetailsWrapper}
      />
      <Stack.Screen name="Step4" component={Step4Wrapper} />
      <Stack.Screen name="Vaccination" component={VaccinationWrapper} />
      <Stack.Screen name="VaccineDetail" component={VaccineDetailWrapper} />
      <Stack.Screen name="LifeMilestoneDetail" component={LifeMilestoneDetailWrapper} />
      <Stack.Screen name="AddVaccine" component={AddVaccineWrapper} />
      <Stack.Screen name="ChildGrowth" component={ChildGrowthWrapper} />
      <Stack.Screen name="AddMeasurement" component={AddMeasurementWrapper} />
      <Stack.Screen
        name="ChildMilestones"
        component={ChildMilestonesWrapper}
      />
      <Stack.Screen name="AddMilestone" component={AddMilestoneWrapper} />
      <Stack.Screen name="Step5" component={Step5Wrapper} />
      <Stack.Screen
        name="InterestsDetails"
        component={InterestsDetailsWrapper}
      />
      <Stack.Screen
        name="InterestsAndActivities"
        component={InterestsAndActivitiesWrapper}
      />
    </Stack.Navigator>
  );
};

export default ProfileNavigator;

