import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { store, setLifeProfileConsent } from '../src/redux';
import lifeProfileServices from '../src/services/lifeProfileServices';
import { medicineServices } from '../src/services/medicineServices';
import ImportantDocumentsScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/ImportantDocumentsScreen';
import DocumentDetailRemindersScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/DocumentDetailRemindersScreen';
import AddPassportScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/AddPassportScreen';
import AddVisaScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/AddVisaScreen';
import AddDrivingLicenceScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/AddDrivingLicenceScreen';
import AddAadhaarScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/AddAadhaarScreen';
import AddPanScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/AddPanScreen';
import AddInsuranceScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/AddInsuranceScreen';
import DrivingLicenceDetailScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/DrivingLicenceDetailScreen';
import VisaDetailScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/VisaDetailScreen';
import AadhaarDetailScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/AadhaarDetailScreen';
import PanDetailScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/PanDetailScreen';
import InsuranceDetailScreen from '../src/screens/completeProfileScreens/importantDocmentsScreens/InsuranceDetailScreen';
import HealthProfileScreen from '../src/screens/completeProfileScreens/innerScreens/HealthProfileScreen';
import HealthProfileInputScreen from '../src/screens/completeProfileScreens/innerScreens/HealthProfileInputScreen';
import HealthProfileDetailsScreen from '../src/screens/completeProfileScreens/innerScreens/HealthProfileDetailsScreen';
import SeniorMedicineScheduleScreen from '../src/screens/completeProfileScreens/innerScreens/SeniorMedicineScheduleScreen';
import AddMedicineScreen from '../src/screens/completeProfileScreens/innerScreens/AddMedicineScreen';

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// Local YYYY-MM-DD string `days` days before today (matches how the detail
// screens parse ISO-ish dates into local midnight).
const isoDaysAgo = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

describe('Section 2 & Section 3 Complete Profile Screens', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('renders ImportantDocumentsScreen landing view and bottom sheet correctly', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <Provider store={store}>
            <ImportantDocumentsScreen />
          </Provider>
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(root.findByProps({ children: 'Important documents' })).toBeTruthy();
    expect(root.findByProps({ children: 'No documents yet' })).toBeTruthy();
    expect(
      root.findByProps({
        children:
          'Add your passport, birth certificate or school ID. HosynQ reminds you before anything expires.',
      }),
    ).toBeTruthy();
    expect(root.findByProps({ children: '+ Add document' })).toBeTruthy();
    expect(root.findByProps({ children: 'Scan a document' })).toBeTruthy();

    // Adding a document is gated on HEALTH_AND_ID consent; grant it so the
    // "+ Add document" button opens the picker sheet instead of the consent modal.
    ReactTestRenderer.act(() => {
      store.dispatch(setLifeProfileConsent({ healthAndId: true, canGive: true }));
    });

    // Trigger "+ Add document" to open bottom sheet
    const addBtn = root.findByProps({ title: '+ Add document' });
    ReactTestRenderer.act(() => {
      addBtn.props.onPress();
    });

    // Check modal contents
    expect(root.findByProps({ children: 'Add a document' })).toBeTruthy();
    expect(root.findByProps({ children: 'Passport' })).toBeTruthy();
  });

  test('renders ImportantDocumentsScreen detail navigation to landing correctly', async () => {
    // The DL detail view is now driven by the fetched documents section; the
    // expired banner is computed from the document's real expiry date.
    jest.spyOn(lifeProfileServices, 'getLifeProfile').mockResolvedValue({
      documents: [
        {
          id: 'dl-1',
          type: 'DRIVING_LICENCE',
          number: 'HR26 2015 0012345',
          expiresOn: isoDaysAgo(10),
          issuedAt: 'Gurugram',
        },
      ],
    } as any);

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <Provider store={store}>
            <ImportantDocumentsScreen memberId="member-aarav" initialStep="details-dl" />
          </Provider>
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(root.findByProps({ children: 'Driving licence' })).toBeTruthy();
    expect(root.findByProps({ children: 'Expired 10 days ago' })).toBeTruthy();
    expect(root.findByProps({ children: "I've renewed it" })).toBeTruthy();

    // Back from the detail view returns to the landing list
    ReactTestRenderer.act(() => {
      root.findByType(DrivingLicenceDetailScreen).props.onBack();
    });
    expect(root.findByProps({ children: 'Important documents' })).toBeTruthy();
  });

  test('renders DocumentDetailRemindersScreen (LPS-07) correctly', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <DocumentDetailRemindersScreen
            documentTitle="Passport"
            userName="Priya"
            fileName="Passport_Priya.pdf"
            documentNumber="**** **** 4471"
            remindAssignees="Priya, Rohan"
            buttonTitle="Save"
          />
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(root.findByProps({ children: 'Passport' })).toBeTruthy();
    expect(root.findByProps({ children: 'Passport_Priya.pdf' })).toBeTruthy();
    expect(root.findByProps({ children: '**** **** 4471' })).toBeTruthy();
    expect(root.findByProps({ children: 'REMIND BEFORE IT EXPIRES' })).toBeTruthy();
    expect(root.findByProps({ children: '6 months' })).toBeTruthy();
    expect(root.findByProps({ children: 'Priya, Rohan' })).toBeTruthy();
    expect(
      root.findByProps({ children: 'Add a renewal task automatically' }),
    ).toBeTruthy();
    expect(root.findByProps({ children: 'Save' })).toBeTruthy();
  });

  test('renders HealthProfileScreen flow (Input -> Save -> Combined Details & Schedule View)', async () => {
    // Save now PATCHes the health section and refreshes profile + medicines
    // before switching to the details view, so stub the network layer.
    const updateSpy = jest
      .spyOn(lifeProfileServices, 'updateLifeProfile')
      .mockResolvedValue({} as any);
    jest.spyOn(lifeProfileServices, 'getFullProfile').mockResolvedValue({} as any);
    jest.spyOn(lifeProfileServices, 'getLifeProfile').mockResolvedValue({} as any);
    jest.spyOn(medicineServices, 'listMedicines').mockResolvedValue({
      medicines: [
        { id: 'm1', name: 'Amlodipine', doseAmount: 1, doseUnit: 'tablet', doses: [{ id: 'd1', timeOfDay: '08:00' }] },
        { id: 'm2', name: 'Metformin', doseAmount: 1, doseUnit: 'tablet', doses: [{ id: 'd2', timeOfDay: '14:00' }] },
        { id: 'm3', name: 'Atorvastatin', doseAmount: 1, doseUnit: 'tablet', doses: [{ id: 'd3', timeOfDay: '21:00' }] },
      ],
    } as any);

    // The details view now renders the saved form values (no hardcoded sample data).
    const healthData = {
      doctor: {
        doctorName: 'Dr. Anjali Rao',
        speciality: 'General physician',
        phoneCode: '+91',
        phoneNumber: '',
        clinicName: '',
        clinicLocation: '',
      },
      allergies: [
        { id: 'a1', label: 'Penicillin' },
        { id: 'a2', label: 'Dust' },
      ],
      conditions: [{ id: 'c1', label: 'Migraine' }],
      medications: [{ id: 'md1', label: 'Vitamin D · weekly' }],
    };

    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <Provider store={store}>
            <HealthProfileScreen
              memberId="member-priya"
              initialMode="input"
              initialData={healthData as any}
            />
          </Provider>
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    // Step 1: Input Screen (Image 1)
    expect(root.findByProps({ children: 'Health profile' })).toBeTruthy();
    expect(root.findByProps({ children: 'DOCTOR' })).toBeTruthy();
    expect(root.findByProps({ children: "Doctor's name" })).toBeTruthy();
    expect(root.findByProps({ children: 'Speciality' })).toBeTruthy();
    expect(root.findByProps({ children: "Doctor's phone" })).toBeTruthy();
    expect(root.findByProps({ children: 'Clinic name' })).toBeTruthy();
    expect(root.findByProps({ children: 'Clinic location' })).toBeTruthy();
    expect(root.findByProps({ children: 'HOSPITAL' })).toBeTruthy();
    expect(root.findByProps({ children: 'Preferred hospital' })).toBeTruthy();
    expect(root.findByProps({ children: 'ALLERGIES AND CONDITIONS' })).toBeTruthy();
    expect(root.findByProps({ children: 'Allergies' })).toBeTruthy();
    expect(root.findByProps({ children: 'Conditions' })).toBeTruthy();
    expect(root.findByProps({ children: 'MEDICATIONS' })).toBeTruthy();
    expect(root.findByProps({ children: 'CHECKUPS' })).toBeTruthy();
    expect(root.findByProps({ children: 'EYESIGHT' })).toBeTruthy();
    expect(root.findByProps({ children: 'Glasses' })).toBeTruthy();
    expect(root.findByProps({ children: 'Attach prescription or reports' })).toBeTruthy();

    // Tap Save button to transition to Combined Details & Schedule View (Image 2 + Image 3)
    const saveBtn = root.findByProps({ title: 'Save' });
    await ReactTestRenderer.act(async () => {
      saveBtn.props.onPress();
    });

    expect(updateSpy).toHaveBeenCalledWith(
      'member-priya',
      expect.objectContaining({ health: expect.any(Object) }),
    );

    // Step 2: Combined Details Screen (Image 2 + Image 3)
    expect(root.findAllByProps({ children: 'Only you and Rohan can see this.' })).toHaveLength(0);
    expect(root.findByProps({ children: 'Dr. Anjali Rao · General physician' })).toBeTruthy();
    expect(root.findByProps({ children: 'Penicillin' })).toBeTruthy();
    expect(root.findByProps({ children: 'Dust' })).toBeTruthy();
    expect(root.findByProps({ children: 'Migraine' })).toBeTruthy();
    expect(root.findByProps({ children: 'Vitamin D · once a week' })).toBeTruthy();
    // Schedule section (Image 3) - built from the member's medicines.
    // (The hardcoded "BP tablets run out on Sunday" banner was removed from the UI.)
    expect(root.findByProps({ children: 'TODAY' })).toBeTruthy();
    expect(root.findByProps({ children: '0 of 3 taken' })).toBeTruthy();
    expect(root.findByProps({ children: 'MORNING · 8:00 AM' })).toBeTruthy();
    expect(root.findByProps({ children: 'AFTERNOON · 2:00 PM' })).toBeTruthy();
    expect(root.findByProps({ children: 'NIGHT · 9:00 PM' })).toBeTruthy();
    expect(root.findAllByProps({ children: 'If a dose is missed' })).toHaveLength(0);
    expect(root.findByProps({ children: '+ Add medicine' })).toBeTruthy();
  });

  test('renders SeniorMedicineScheduleScreen (LPS-11) correctly', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <SeniorMedicineScheduleScreen />
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(
      root.findByProps({ children: 'BP tablets run out on Sunday' }),
    ).toBeTruthy();
    expect(root.findByProps({ children: 'TODAY' })).toBeTruthy();
    expect(root.findByProps({ children: '3 of 5 taken' })).toBeTruthy();
    expect(root.findByProps({ children: 'MORNING · 8:00 AM' })).toBeTruthy();
    expect(root.findByProps({ children: 'AFTERNOON · 2:00 PM' })).toBeTruthy();
    expect(root.findByProps({ children: 'NIGHT · 9:00 PM' })).toBeTruthy();
    expect(root.findAllByProps({ children: 'If a dose is missed' })).toHaveLength(0);
    expect(root.findByProps({ children: '+ Add medicine' })).toBeTruthy();
  });

  test('renders AddMedicineScreen (LPS-11a) correctly', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddMedicineScreen />
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(root.findByProps({ children: 'Add medicine' })).toBeTruthy();
    expect(root.findAllByProps({ children: 'Step 1 of 2 · For Dadi' })).toHaveLength(0);
    expect(root.findAllByProps({ children: 'Scan the prescription instead' })).toHaveLength(0);
    expect(root.findByProps({ children: 'TYPE' })).toBeTruthy();
    expect(root.findByProps({ children: 'Tablet' })).toBeTruthy();
    expect(root.findByProps({ children: 'TAKE IT' })).toBeTruthy();
    expect(root.findByProps({ children: 'After food' })).toBeTruthy();
    expect(root.findByProps({ children: 'Next: set times' })).toBeTruthy();
  });

  test('renders AddPassportScreen with inline photo upload and disabled save when empty', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddPassportScreen />
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(root.findByProps({ children: 'Add passport' })).toBeTruthy();
    expect(root.findByProps({ children: 'For Priya' })).toBeTruthy();
    expect(root.findByProps({ children: 'Name as on passport' })).toBeTruthy();
    expect(root.findByProps({ children: 'Passport number' })).toBeTruthy();
    expect(root.findByProps({ children: 'Date of issue' })).toBeTruthy();
    expect(root.findByProps({ children: 'Date of expiry' })).toBeTruthy();
    expect(root.findByProps({ children: 'Place of issue' })).toBeTruthy();
    expect(root.findByProps({ children: 'Save passport' })).toBeTruthy();

    // Photo upload is now an inline field at the top of the form (the old
    // "Upload Passport Photos" modal on save was removed).
    expect(root.findByProps({ children: 'DOCUMENT PHOTO' })).toBeTruthy();

    // With an empty form the save button is disabled.
    expect(root.findByProps({ title: 'Save passport' }).props.disabled).toBe(true);
  });

  test('AddPassportScreen saves a complete passport via onSaveSuccess', () => {
    const onSaveSuccess = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddPassportScreen
            initialData={{
              fullName: 'Priya Sharma',
              passportNumber: 'Z1234471',
              issueDate: '12 Mar 2019',
              expiryDate: '11 Mar 2029',
              placeOfIssue: 'Delhi',
            }}
            onSaveSuccess={onSaveSuccess}
          />
        </SafeAreaProvider>,
      );
    });

    const savePassportBtn = renderer!.root.findByProps({ title: 'Save passport' });
    expect(savePassportBtn.props.disabled).toBe(false);
    ReactTestRenderer.act(() => {
      savePassportBtn.props.onPress();
    });

    expect(onSaveSuccess).toHaveBeenCalledWith(
      expect.objectContaining({ passportNumber: 'Z1234471', placeOfIssue: 'Delhi' }),
      undefined,
    );
  });

  test('renders AddVisaScreen correctly', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddVisaScreen />
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(root.findByProps({ children: 'Add visa' })).toBeTruthy();
    expect(root.findByProps({ children: 'For Priya' })).toBeTruthy();
    expect(root.findByProps({ children: 'Tourist or business' })).toBeTruthy();
    expect(root.findByProps({ children: 'Visa number' })).toBeTruthy();
    expect(root.findByProps({ children: 'Save visa' })).toBeTruthy();
  });

  test('renders AddDrivingLicenceScreen and DrivingLicenceDetailScreen correctly', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddDrivingLicenceScreen />
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(root.findByProps({ children: 'Add driving licence' })).toBeTruthy();
    expect(root.findByProps({ children: 'Licence number' })).toBeTruthy();
    expect(root.findByProps({ children: 'Car (LMV)' })).toBeTruthy();
    expect(root.findByProps({ children: 'Save licence' })).toBeTruthy();

    let detailRenderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      detailRenderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <DrivingLicenceDetailScreen rawExpiryDate={isoDaysAgo(10)} />
        </SafeAreaProvider>,
      );
    });
    const detailRoot = detailRenderer!.root;
    expect(detailRoot.findByProps({ children: 'Driving licence' })).toBeTruthy();
    expect(detailRoot.findByProps({ children: 'Expired 10 days ago' })).toBeTruthy();
    expect(detailRoot.findByProps({ children: "I've renewed it" })).toBeTruthy();
  });

  test('renders AddAadhaarScreen, AddPanScreen, and AddInsuranceScreen correctly', () => {
    let aadhaarRenderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      aadhaarRenderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddAadhaarScreen />
        </SafeAreaProvider>,
      );
    });
    expect(aadhaarRenderer!.root.findByProps({ children: 'Add Aadhaar' })).toBeTruthy();
    expect(aadhaarRenderer!.root.findByProps({ children: 'Keep only the last 4 numbers' })).toBeTruthy();

    let panRenderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      panRenderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddPanScreen />
        </SafeAreaProvider>,
      );
    });
    expect(panRenderer!.root.findByProps({ children: 'Add PAN' })).toBeTruthy();
    // The PAN hint is now inline validation shown while the PAN is incomplete.
    expect(panRenderer!.root.findByProps({ children: 'Fix the PAN to save.' })).toBeTruthy();
    const panInput = panRenderer!.root.findByProps({ placeholder: 'e.g. ABCPE1234F' });
    ReactTestRenderer.act(() => {
      panInput.props.onChangeText('ABCPE');
    });
    expect(
      panRenderer!.root.findByProps({
        children: 'PAN has 10 characters, like ABCPE1234F (5/10 entered).',
      }),
    ).toBeTruthy();

    let insuranceRenderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      insuranceRenderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddInsuranceScreen />
        </SafeAreaProvider>,
      );
    });
    expect(insuranceRenderer!.root.findByProps({ children: 'Add insurance' })).toBeTruthy();
    expect(insuranceRenderer!.root.findByProps({ children: 'Save insurance' })).toBeTruthy();
  });

  test('renders VisaDetailScreen, AadhaarDetailScreen, PanDetailScreen, and InsuranceDetailScreen correctly', () => {
    let visaRenderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      visaRenderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <VisaDetailScreen />
        </SafeAreaProvider>,
      );
    });
    expect(visaRenderer!.root.findByProps({ children: 'US visa (B1/B2)' })).toBeTruthy();
    expect(visaRenderer!.root.findByProps({ children: 'H1234567' })).toBeTruthy();

    let aadhaarRenderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      aadhaarRenderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AadhaarDetailScreen aadhaarNumber="123456782290" fullName="Riya Sharma" />
        </SafeAreaProvider>,
      );
    });
    expect(aadhaarRenderer!.root.findByProps({ children: 'Aadhaar' })).toBeTruthy();
    expect(aadhaarRenderer!.root.findByProps({ children: 'Saved in Family Vault' })).toBeTruthy();
    // Last four come from the real number, and no photo means none is claimed.
    expect(aadhaarRenderer!.root.findByProps({ children: '•••• •••• 2290' })).toBeTruthy();
    expect(aadhaarRenderer!.root.findByProps({ children: 'No Aadhaar card uploaded' })).toBeTruthy();
    expect(aadhaarRenderer!.root.findByProps({ children: 'Not uploaded' })).toBeTruthy();
    expect(aadhaarRenderer!.root.findByProps({ title: 'Edit' })).toBeTruthy();

    let panRenderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      panRenderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <PanDetailScreen panNumber="ABCDE 1234 F" />
        </SafeAreaProvider>,
      );
    });
    expect(panRenderer!.root.findByProps({ children: 'PAN' })).toBeTruthy();
    expect(panRenderer!.root.findByProps({ children: 'ABCDE 1234 F' })).toBeTruthy();

    let insuranceRenderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      insuranceRenderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <InsuranceDetailScreen />
        </SafeAreaProvider>,
      );
    });
    expect(insuranceRenderer!.root.findByProps({ children: 'Star Health Family Floater' })).toBeTruthy();
    expect(insuranceRenderer!.root.findByProps({ children: '•••• 5521' })).toBeTruthy();
  });
});

