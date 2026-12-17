import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import ImagePicker from 'react-native-image-crop-picker';
import documentsServices from '../src/services/documentsServices';
import * as permissionsUtils from '../src/utils/permissions';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import remindersServices from '../src/services/remindersServices';
import vaultReducer from '../src/redux/features/vault/vaultSlice';
import {
  mockVaultBillElectric,
  mockVaultHomeResponse,
  mockVaultMotorPolicy,
} from '../src/__test_fixtures__/vaultFixtures';
import {
  AddSheetModal,
  CreateReminderModal,
  ScanDocumentModal,
  AskHosynQModal,
  UploadDocumentModal,
  ConfirmationToast,
  FamilyVaultModal,
} from '../src/screens/mainScreens/addFlow';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderWithProvider = async (element: React.ReactElement) => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={initialMetrics}>
        {element}
      </SafeAreaProvider>
    );
  });
  return renderer!;
};

describe('Add Flow Components (ADD-01 to ADD-25)', () => {
  it('renders AddSheetModal (ADD-01) with 6 grid actions and AI prompt', async () => {
    const onSelectTask = jest.fn();
    const onSelectEvent = jest.fn();
    const onSelectReminder = jest.fn();
    const onSelectList = jest.fn();
    const onSelectScan = jest.fn();
    const onSelectUpload = jest.fn();
    const onSelectAsk = jest.fn();
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <AddSheetModal
        visible={true}
        onClose={onClose}
        onSelectTask={onSelectTask}
        onSelectEvent={onSelectEvent}
        onSelectReminder={onSelectReminder}
        onSelectList={onSelectList}
        onSelectScan={onSelectScan}
        onSelectUpload={onSelectUpload}
        onSelectAsk={onSelectAsk}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Add to HosynQ');
    expect(texts).toContain('Ask HosynQ to add something');
    expect(texts).toContain('Task');
    expect(texts).toContain('Event');
    expect(texts).toContain('Reminder');
    expect(texts).toContain('List');
    expect(texts).toContain('Scan');
    expect(texts).toContain('Upload');

    // Tap on Reminder
    const reminderBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => t.props.accessibilityLabel === 'Add Reminder');
    expect(reminderBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      reminderBtn?.props.onPress();
    });
    expect(onSelectReminder).toHaveBeenCalled();
  });

  it('renders CreateReminderModal (ADD-02) and saves reminder', async () => {
    const onSave = jest.fn();
    const onClose = jest.fn();
    const createSpy = jest
      .spyOn(remindersServices, 'createReminder')
      .mockResolvedValueOnce({
        success: true,
        reminder: {
          id: '6f9bd72b-40a7-4e10-9bfa-0ac5b2092e60',
          text: 'Call the plumber about the kitchen tap',
          remindOns: ['2026-11-27'],
          remindOn: '2026-11-27',
          remindTime: '19:00',
          repeat: null,
          repeatDays: [],
          repeatEndsOn: null,
          status: 'UPCOMING',
          done: false,
          members: [],
          canEdit: true,
        },
      });

    const renderer = await renderWithProvider(
      <CreateReminderModal
        visible={true}
        onClose={onClose}
        onSaveReminder={onSave}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('New reminder');
    expect(texts).toContain('Remind me to...');
    expect(texts).toContain('At a time');
    expect(texts).toContain('At a place');
    expect(texts).toContain('Evening 7:00 PM');
    expect(texts).toContain('ON THESE DAYS');
    expect(texts).toContain('Set reminder');

    const input = renderer.root.findByType(TextInput);
    await ReactTestRenderer.act(async () => {
      input.props.onChangeText('Call the plumber about the kitchen tap');
    });

    const submitBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => t.props.accessibilityLabel === 'Set reminder');
    expect(submitBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      await submitBtn?.props.onPress();
    });
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Call the plumber about the kitchen tap',
        remindTime: '19:00',
        remindOns: [expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)],
      })
    );
    expect(createSpy.mock.calls[0][0]).not.toHaveProperty('remindOn');
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Call the plumber about the kitchen tap',
        type: 'time',
      })
    );
    createSpy.mockRestore();
  });

  it('renders ScanDocumentModal (ADD-05 -> ADD-10 -> ADD-14 -> ADD-17)', async () => {
    const onItemsAdded = jest.fn();
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <ScanDocumentModal
        visible={true}
        onClose={onClose}
        onItemsAdded={onItemsAdded}
        initialPermission="granted"
      />
    );

    let texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Scan document');
    expect(texts).toContain('Edges found. Hold steady...');

    // Tap Done to advance stage to reading
    const doneBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t.findAllByType(Text).find((txt) => txt.props.children === 'Done');
        return Boolean(textChild);
      });
    expect(doneBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      doneBtn?.props.onPress();
    });

    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Reading your document');
    expect(texts).toContain('Uploaded securely');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders Camera Permission Prompt (ADD-04) and opens camera on allow', async () => {
    const onItemsAdded = jest.fn();
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <ScanDocumentModal
        visible={true}
        onClose={onClose}
        onItemsAdded={onItemsAdded}
        initialPermission="not_determined"
      />
    );

    let texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Let HosynQ use your camera');
    expect(texts).toContain('Allow camera');
    expect(texts).toContain('Not now');

    // Tap Allow camera
    const allowBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t
          .findAllByType(Text)
          .find((txt) => txt.props.children === 'Allow camera');
        return Boolean(textChild);
      });
    expect(allowBtn).toBeTruthy();

    const reqSpy = jest
      .spyOn(permissionsUtils, 'ensurePermission')
      .mockResolvedValue(true);

    await ReactTestRenderer.act(async () => {
      await allowBtn?.props.onPress();
    });

    reqSpy.mockRestore();

    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Scan document');
    expect(texts).toContain('Edges found. Hold steady...');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders Camera Permission Denied (ADD-04b) and allows file upload fallback', async () => {
    const onItemsAdded = jest.fn();
    const onClose = jest.fn();
    const onOpenUpload = jest.fn();

    const renderer = await renderWithProvider(
      <ScanDocumentModal
        visible={true}
        onClose={onClose}
        onItemsAdded={onItemsAdded}
        onOpenUpload={onOpenUpload}
        initialPermission="denied"
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Camera is off for HosynQ');
    expect(texts).toContain('Open Settings');
    expect(texts).toContain('Upload a file instead');

    // Tap Upload a file instead
    const uploadInsteadBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t
          .findAllByType(Text)
          .find((txt) => txt.props.children === 'Upload a file instead');
        return Boolean(textChild);
      });
    expect(uploadInsteadBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      uploadInsteadBtn?.props.onPress();
    });

    expect(onClose).toHaveBeenCalled();
    expect(onOpenUpload).toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders AskHosynQModal (ADD-19) with suggestion chips and proposal workflow', async () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <AskHosynQModal
        visible={true}
        onClose={onClose}
        onConfirmAdded={onConfirm}
        thinkingDurationMs={0}
      />
    );

    let texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Ask HosynQ');
    expect(texts).toContain('What should I add?');
    expect(texts).toContain('Remind Dadi about her BP tablets at 9 PM every day');

    // Tap suggestion
    const suggestionBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t.findAllByType(Text).find((txt) =>
          typeof txt.props.children === 'string' &&
          txt.props.children.includes('Rohan picks up Anaya')
        );
        return Boolean(textChild);
      });
    expect(suggestionBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      suggestionBtn?.props.onPress();
    });

    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Here’s what I’ll add. Check it, then confirm.');
    expect(texts).toContain('Confirm');

    // Tap Confirm
    const confirmBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t.findAllByType(Text).find((txt) => txt.props.children === 'Confirm');
        return Boolean(textChild);
      });
    expect(confirmBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      confirmBtn?.props.onPress();
    });

    expect(onConfirm).toHaveBeenCalled();
  });

  it('renders ConfirmationToast (ADD-03) with message and actions', async () => {
    const onUndo = jest.fn();
    const onView = jest.fn();

    const renderer = await renderWithProvider(
      <ConfirmationToast
        visible={true}
        message="Reminder set for 7:00 PM today"
        type="success"
        onUndo={onUndo}
        onView={onView}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Reminder set for 7:00 PM today');
    expect(texts).toContain('View');
    expect(texts).toContain('Undo');
  });

  it('renders Photos/files permission prompt (ADD-06)', async () => {
    const onFileSelected = jest.fn();
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <UploadDocumentModal
        visible={true}
        onClose={onClose}
        onFileSelected={onFileSelected}
        initialPermissionStatus="prompt"
      />
    );

    let texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('SYSTEM PROMPT · SHOWN BY THE PHONE');
    expect(texts).toContain('“HosynQ” would like to access your photos');
    expect(texts).toContain('HOSYNQ WRITES THIS LINE');
    expect(texts).toContain('HosynQ only looks at a photo when you choose it to upload.');
    expect(texts).toContain('Select Photos...');
    expect(texts).toContain('Allow Access to All Photos');

    // Tap "Allow Access to All Photos"
    const allowBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t
          .findAllByType(Text)
          .find((txt) => txt.props.children === 'Allow Access to All Photos');
        return Boolean(textChild);
      });
    expect(allowBtn).toBeTruthy();

    const reqSpy = jest
      .spyOn(permissionsUtils, 'ensurePermission')
      .mockResolvedValue(true);

    await ReactTestRenderer.act(async () => {
      await allowBtn?.props.onPress();
    });

    reqSpy.mockRestore();

    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Photos or Files');
  });

  it('renders UploadDocumentModal (ADD-07)', async () => {
    const onFileSelected = jest.fn();
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <UploadDocumentModal
        visible={true}
        onClose={onClose}
        onFileSelected={onFileSelected}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Photos or Files');
    expect(texts).toContain('Choose from Photos');
    expect(texts).toContain('Browse Files');

    // Tap Choose from Photos quick action
    const photoBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t
          .findAllByType(Text)
          .find((txt) => txt.props.children === 'Choose from Photos');
        return Boolean(textChild);
      });
    expect(photoBtn).toBeTruthy();

    const checkSpy = jest
      .spyOn(permissionsUtils, 'ensurePermission')
      .mockResolvedValue(true);
    const pickerSpy = jest
      .spyOn(ImagePicker, 'openPicker')
      .mockResolvedValue({
        path: 'file:///IMG_2041.jpg',
        filename: 'IMG_2041.jpg',
        mime: 'image/jpeg',
        size: 2100000,
      } as any);

    await ReactTestRenderer.act(async () => {
      await photoBtn?.props.onPress();
    });

    expect(onFileSelected).toHaveBeenCalledWith('IMG_2041.jpg', {
      uri: 'file:///IMG_2041.jpg',
      name: 'IMG_2041.jpg',
      type: 'image/jpeg',
      size: 2100000,
    });

    checkSpy.mockRestore();
    pickerSpy.mockRestore();
  });

  it('renders File not supported error screen (ADD-08) when unsupported file is chosen', async () => {
    const onFileSelected = jest.fn();
    const onClose = jest.fn();
    const onScanWithCamera = jest.fn();

    const renderer = await renderWithProvider(
      <UploadDocumentModal
        visible={true}
        onClose={onClose}
        onFileSelected={onFileSelected}
        onScanWithCamera={onScanWithCamera}
        initialError="unsupported"
      />
    );

    let texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Upload');
    expect(texts).toContain('Choose a photo or PDF');
    expect(texts).toContain('PDF, JPG or JPEG · up to 25 MB');
    expect(texts).toContain('Unsupported file');
    expect(texts).toContain('Unsupported format');
    expect(texts).toContain('This file type isn’t supported');
    expect(texts).toContain(
      'HosynQ can read PDF, JPG and JPEG files. Save the sheet as a PDF and try again.'
    );
    expect(texts).toContain('Choose another file');
    expect(texts).not.toContain('Scan with camera instead');

    // Tap "Choose another file" to return to picker
    const chooseAnotherBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t
          .findAllByType(Text)
          .find((txt) => txt.props.children === 'Choose another file');
        return Boolean(textChild);
      });
    expect(chooseAnotherBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      chooseAnotherBtn?.props.onPress();
    });

    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Photos or Files');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders File too large error screen (ADD-09) when file exceeds size limit', async () => {
    const onFileSelected = jest.fn();
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <UploadDocumentModal
        visible={true}
        onClose={onClose}
        onFileSelected={onFileSelected}
        initialError="too_large"
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Upload');
    expect(texts).toContain('Large file');
    expect(texts).toContain('Exceeds 25 MB limit');
    expect(texts).toContain('This file is too large');
    expect(texts).toContain(
      'Files can be up to 25 MB. Try scanning fewer pages, or split the PDF.'
    );
    expect(texts).toContain('Choose another file');
    expect(texts).not.toContain('Scan with camera instead');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders Saved, no actions found (ADD-11) when photo has no actions', async () => {
    const onItemsAdded = jest.fn();
    const onClose = jest.fn();
    const onTypeDetails = jest.fn();
    const onOpenVault = jest.fn();

    const renderer = await renderWithProvider(
      <ScanDocumentModal
        visible={true}
        onClose={onClose}
        onItemsAdded={onItemsAdded}
        onTypeDetailsMyself={onTypeDetails}
        onOpenVault={onOpenVault}
        scannedFileName="IMG_2041.jpg"
      />
    );

    // 1. Verify pending screen (ADD-10 · Reading your document) is shown first
    let texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Reading your document');
    expect(texts).toContain('Uploaded securely');
    expect(texts).toContain('Reading the text');
    expect(texts).toContain('Finding dates, people and actions');
    expect(texts).toContain('70%');

    // 2. Complete reading doc -> transitions to saved screen (ADD-11)
    const readingCard = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => t.props.accessibilityLabel === 'Complete reading document');
    expect(readingCard).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      readingCard?.props.onPress();
    });

    // 3. Verify Saved, no actions found screen is shown
    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    // Nothing is saved by /documents/read, so the screen must not say "Saved".
    expect(texts).toContain('Nothing to add');
    expect(texts).toContain(
      'We didn’t find any dates, tasks or reminders in this photo. It isn’t saved yet. Tap Save to Family Vault to keep it in Documents.'
    );
    expect(texts).toContain('Photo · Not saved yet');
    expect(texts).not.toContain('Saved. Nothing to add.');
    expect(texts).toContain('IMG_2041.jpg');
    expect(texts).toContain('Done');
    expect(texts).toContain('Open in Family Vault');
    expect(texts).toContain('Add a task anyway');

    // Tap "Add a task anyway"
    const addTaskBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t
          .findAllByType(Text)
          .find((txt) => txt.props.children === 'Add a task anyway');
        return Boolean(textChild);
      });
    expect(addTaskBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      addTaskBtn?.props.onPress();
    });

    expect(onTypeDetails).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders Couldn’t read this (ADD-12) when photo is blurry or dark', async () => {
    const onItemsAdded = jest.fn();
    const onClose = jest.fn();
    const onTypeDetails = jest.fn();

    const renderer = await renderWithProvider(
      <ScanDocumentModal
        visible={true}
        onClose={onClose}
        onItemsAdded={onItemsAdded}
        onTypeDetailsMyself={onTypeDetails}
        scannedFileName="Blurry_photo_document.jpg"
        initialPermission="granted"
      />
    );

    // 1. Verify pending screen (ADD-10 · Reading your document) is shown first
    let texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Reading your document');
    expect(texts).toContain('Uploaded securely');
    expect(texts).toContain('Finding dates, people and actions');

    // 2. Complete reading doc with issue -> transitions to Couldn't read screen (ADD-12)
    const readingCard = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => t.props.accessibilityLabel === 'Complete reading document');
    expect(readingCard).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      readingCard?.props.onPress();
    });

    // 3. Verify Couldn’t read this screen is shown
    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('We couldn’t read this');
    expect(texts).toContain(
      'The photo looks blurry or too dark. Scan it again in better light, or type in the details yourself.'
    );
    expect(texts).toContain('Scan again');
    expect(texts).toContain('Type the details myself');

    // Tap "Scan again" -> goes to camera viewfinder
    const scanAgainBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t
          .findAllByType(Text)
          .find((txt) => txt.props.children === 'Scan again');
        return Boolean(textChild);
      });
    expect(scanAgainBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      scanAgainBtn?.props.onPress();
    });

    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Scan document');
    expect(texts).toContain('Edges found. Hold steady...');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders FamilyVaultModal (ADD-13) with categories, search and file list', async () => {
    const onClose = jest.fn();
    const vaultStore = configureStore({
      reducer: {
        vault: vaultReducer,
        family: (state = { basicFamilyData: null, myFamilyData: null }) =>
          state,
      },
      preloadedState: {
        vault: {
          home: mockVaultHomeResponse,
          lifeProfileDocs: null,
          items: [mockVaultMotorPolicy, mockVaultBillElectric],
          selectedItem: null,
          lastScan: null,
          hasLoadedHome: true,
          hasLoadedLifeProfileDocs: false,
          hasLoadedItems: true,
          loadingHome: false,
          loadingLifeProfileDocs: false,
          loadingItems: false,
          loadingDetail: false,
          scanningDocument: false,
          submitting: false,
          error: null,
        },
      },
    });

    const renderer = await renderWithProvider(
      <Provider store={vaultStore}>
        <FamilyVaultModal visible={true} onClose={onClose} />
      </Provider>
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Family Vault');
    expect(texts).toContain('Car insurance · Renews in 19 days');
    expect(texts).toContain('Insurance');
    expect(texts).toContain('Warranties & bills');
    expect(texts).toContain('Home assets');
    expect(texts).toContain('Important contacts');
    expect(texts).toContain('Scans and uploads');
    expect(texts).toContain('RECENTLY ADDED');
    expect(texts).toContain('Car insurance');
    expect(texts).toContain('Electricity · BSES');

    // Tap back button
    const backBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => t.props.accessibilityLabel === 'Back');
    expect(backBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      backBtn?.props.onPress();
    });

    expect(onClose).toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders AskHosynQModal thinking (ADD-20), clarifying (ADD-21), and editing (ADD-23)', async () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();

    // 1. Thinking state
    let renderer = await renderWithProvider(
      <AskHosynQModal
        visible={true}
        onClose={onClose}
        onConfirmAdded={onConfirm}
        initialStage="thinking"
        thinkingDurationMs={0}
      />
    );

    let texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Working out the dates and people...');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });

    // 2. Clarifying question state (ADD-21)
    renderer = await renderWithProvider(
      <AskHosynQModal
        visible={true}
        onClose={onClose}
        onConfirmAdded={onConfirm}
        initialStage="clarifying"
        thinkingDurationMs={0}
      />
    );

    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Which Friday?');
    expect(texts).toContain('This Friday, 6 Nov');
    expect(texts).toContain('Next Friday, 13 Nov');
    expect(texts).toContain('What time is the meeting?');
    expect(texts).toContain('3:00 PM');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });

    // 3. Edit proposal state (ADD-23)
    renderer = await renderWithProvider(
      <AskHosynQModal
        visible={true}
        onClose={onClose}
        onConfirmAdded={onConfirm}
        initialStage="editing"
        thinkingDurationMs={0}
      />
    );

    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Edit before adding');
    expect(texts).toContain('EVENT');
    expect(texts).toContain('REMINDER');
    expect(texts).toContain('Confirm and add');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders AskHosynQModal couldn’t understand state (ADD-24) with task/event fallbacks', async () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    const onMakeTask = jest.fn();
    const onMakeEvent = jest.fn();

    const renderer = await renderWithProvider(
      <AskHosynQModal
        visible={true}
        onClose={onClose}
        onConfirmAdded={onConfirm}
        onMakeTask={onMakeTask}
        onMakeEvent={onMakeEvent}
        initialStage="couldNotUnderstand"
        thinkingDurationMs={0}
      />
    );

    const texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain(
      'Sorry, I’m not sure what to add. What needs doing, and when? For example: “Book Dadi’s eye check-up next Tuesday.”'
    );
    expect(texts).toContain('Make a task instead');
    expect(texts).toContain('Make an event instead');

    // Tap "Make a task instead"
    const makeTaskBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) => {
        const textChild = t
          .findAllByType(Text)
          .find((txt) => txt.props.children === 'Make a task instead');
        return Boolean(textChild);
      });
    expect(makeTaskBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      makeTaskBtn?.props.onPress();
    });

    expect(onMakeTask).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('reads uploaded document via POST /documents/read and saves via POST /documents/save', async () => {
    const readSpy = jest
      .spyOn(documentsServices, 'readDocument')
      .mockResolvedValue({
        success: true,
        scanId: 'scan-uuid-123',
        documentTitle: 'Electricity Bill',
        pageCount: 1,
        summary: 'Electricity bill due on 28 Dec 2026 for ₹2,840.',
        items: [
          {
            id: 'item-1',
            kind: 'TASK',
            title: 'Pay Electricity Bill',
            date: '2026-12-28',
            startTime: '18:00',
            notes: 'Amount ₹2,840',
            confidence: 'HIGH',
          },
        ],
      });
    const saveSpy = jest
      .spyOn(documentsServices, 'saveDocument')
      .mockResolvedValue({ success: true });

    const onItemsAdded = jest.fn();
    const onClose = jest.fn();

    const renderer = await renderWithProvider(
      <ScanDocumentModal
        visible={true}
        onClose={onClose}
        onItemsAdded={onItemsAdded}
        uploadedFile={{
          uri: 'file:///bill.pdf',
          name: 'bill.pdf',
          type: 'application/pdf',
          size: 512000,
        }}
      />,
    );

    // Flush async readDocument promise
    await ReactTestRenderer.act(async () => {
      await Promise.resolve();
    });

    expect(readSpy).toHaveBeenCalledWith({
      uri: 'file:///bill.pdf',
      name: 'bill.pdf',
      type: 'application/pdf',
      size: 512000,
    });

    const textsAfterRead = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children,
      );
    expect(textsAfterRead).toContain('Electricity Bill');
    expect(textsAfterRead).toContain('Pay Electricity Bill');
    expect(textsAfterRead).toContain('Add 1 item');

    const addBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find((t) =>
        t
          .findAllByType(Text)
          .some((txt) => {
            const val = Array.isArray(txt.props.children)
              ? txt.props.children.join('')
              : txt.props.children;
            return val === 'Add 1 item';
          }),
      );
    expect(addBtn).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      await addBtn?.props.onPress();
    });

    expect(saveSpy).toHaveBeenCalledTimes(1);
    const savedPayload = saveSpy.mock.calls[0][0];
    expect(savedPayload.scanId).toBe('scan-uuid-123');
    expect(savedPayload.items?.[0]).toMatchObject({
      kind: 'TASK',
      title: 'Pay Electricity Bill',
      date: '2026-12-28',
    });

    const textsAfterSave = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children,
      );
    expect(textsAfterSave).toContain('Added to your family');

    readSpy.mockRestore();
    saveSpy.mockRestore();
    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });

  it('renders ConfirmationToast (ADD-18 and ADD-25) toasts', async () => {
    const onUndo = jest.fn();

    // ADD-18 Ignored
    let renderer = await renderWithProvider(
      <ConfirmationToast
        visible={true}
        message="Ignored. Nothing was added. The file is saved."
        onUndo={onUndo}
      />
    );

    let texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Ignored. Nothing was added. The file is saved.');
    expect(texts).toContain('Undo');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });

    // ADD-25 Cancelled
    renderer = await renderWithProvider(
      <ConfirmationToast
        visible={true}
        message="Cancelled. Nothing was changed."
        onUndo={onUndo}
      />
    );

    texts = renderer.root
      .findAllByType(Text)
      .map((n) =>
        Array.isArray(n.props.children)
          ? n.props.children.join('')
          : n.props.children
      );

    expect(texts).toContain('Cancelled. Nothing was changed.');
    expect(texts).toContain('Undo');

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });
  describe('Scan read outcomes and error handling', () => {
    const PHOTO = { uri: 'file:///scan.jpg', name: 'scan.jpg', type: 'image/jpeg', size: 400000 };
    const allTexts = (r: ReactTestRenderer.ReactTestRenderer) =>
      r.root
        .findAllByType(Text)
        .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children));
    const pressByLabel = async (r: ReactTestRenderer.ReactTestRenderer, label: string) => {
      const btn = r.root.findAllByType(TouchableOpacity).find((t) => t.props.accessibilityLabel === label);
      expect(btn).toBeTruthy();
      await ReactTestRenderer.act(async () => {
        btn?.props.onPress();
        await Promise.resolve();
      });
    };
    const flush = async () => {
      await ReactTestRenderer.act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
    };

    afterEach(() => jest.restoreAllMocks());

    it('shows "We couldn’t read this" when the server says UNREADABLE, not "Nothing to add"', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockResolvedValue({
        success: true, status: 'UNREADABLE', scanId: 'scan-1', documentTitle: 'scan.jpg', items: [],
      } as any);
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      const texts = allTexts(r);
      expect(texts).toContain('We couldn’t read this');
      expect(texts).not.toContain('Nothing to add');
      expect(texts).toContain('Scan again');
      await ReactTestRenderer.act(async () => r.unmount());
    });

    it('labels a PDF with nothing found as a PDF that is not saved yet', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockResolvedValue({
        success: true, status: 'NOTHING_FOUND', scanId: 'scan-2', documentTitle: 'letter.pdf', items: [],
      } as any);
      const r = await renderWithProvider(
        <ScanDocumentModal
          visible onClose={jest.fn()} onItemsAdded={jest.fn()}
          uploadedFile={{ uri: 'file:///letter.pdf', name: 'letter.pdf', type: 'application/pdf' }}
        />,
      );
      await flush();
      const texts = allTexts(r);
      expect(texts).toContain('Nothing to add');
      expect(texts).toContain('PDF · Not saved yet');
      expect(texts).toContain('Save to Family Vault');
      await ReactTestRenderer.act(async () => r.unmount());
    });

    it('on a network error shows "Couldn’t connect" (never the raw "Network Error") and Try again resends the same file', async () => {
      const readSpy = jest
        .spyOn(documentsServices, 'readDocument')
        .mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        .mockResolvedValueOnce({
          success: true, status: 'FOUND', scanId: 'scan-3', documentTitle: 'Bill',
          items: [{ id: 'i1', kind: 'TASK', title: 'Pay bill', date: '2026-12-28', confidence: 'HIGH' }],
        } as any);
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      let texts = allTexts(r);
      expect(texts).toContain('Couldn’t connect');
      expect(texts).not.toContain('Network Error');
      expect(texts).toContain('Try again');
      expect(texts).not.toContain('Scan again');

      await pressByLabel(r, 'Try again');
      await flush();
      expect(readSpy).toHaveBeenCalledTimes(2);
      expect(readSpy.mock.calls[1][0]).toEqual(PHOTO);
      texts = allTexts(r);
      expect(texts).toContain('Pay bill');
      await ReactTestRenderer.act(async () => r.unmount());
    });

    it('on a timeout says it took too long and offers Try again', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockRejectedValue(
        Object.assign(new Error('timeout of 60000ms exceeded'), { code: 'ECONNABORTED' }),
      );
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      const texts = allTexts(r);
      expect(texts).toContain('This is taking too long');
      expect(texts).toContain('Try again');
      expect(texts.join(' ')).not.toMatch(/60000ms/);
      await ReactTestRenderer.act(async () => r.unmount());
    });

    it('a file the server refuses shows its message and Scan again (retrying the same file would not help)', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockRejectedValue({
        message: 'Request failed with status code 400',
        response: { status: 400, data: { message: 'That file is larger than 15 MB. Choose a smaller one.' } },
      });
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      const texts = allTexts(r);
      expect(texts).toContain('This file is too big');
      expect(texts).toContain('That file is larger than 15 MB. Choose a smaller one.');
      expect(texts).toContain('Scan again');
      expect(texts).not.toContain('Try again');
      await ReactTestRenderer.act(async () => r.unmount());
    });

    // The read response the server sends for an electricity bill with no dates in it.
    const BILL_READ = {
      success: true,
      status: 'NOTHING_FOUND',
      scanId: 'c4da6b52-43a3-4086-a6b6-6961428383a4',
      documentTitle: 'TGSPDCL Electricity Bill',
      pageCount: 1,
      items: [],
      vaultPrefill: { recommended: true, title: 'TGSPDCL Electricity Bill', hasExpiry: false, dueOn: null },
      documentInfo: { type: 'BILL', category: 'OTHER', number: '042827142', nameOnDocument: 'VASEPALLY SRINIVASU REDDY' },
    };

    it('shows the bill type, its number and the name on it, and says it goes under Bills', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockResolvedValue(BILL_READ as any);
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      const texts = allTexts(r);
      expect(texts).toContain('Nothing to add');
      expect(texts).toContain('TGSPDCL Electricity Bill');
      expect(texts).toContain('Bill · Photo · Not saved yet');
      expect(texts).toContain('No. 042827142');
      expect(texts).toContain('VASEPALLY SRINIVASU REDDY');
      expect(texts.some((t) => typeof t === 'string' && t.includes('keep it in Bills & warranties'))).toBe(true);
      await ReactTestRenderer.act(async () => r.unmount());
    });

    it('Save to Family Vault files a bill under WARRANTIES_BILLS with its number and name in the notes', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockResolvedValue(BILL_READ as any);
      const saveSpy = jest.spyOn(documentsServices, 'saveDocument').mockResolvedValue({ success: true } as any);
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} onOpenVault={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      await pressByLabel(r, 'Open in Family Vault');
      await flush();
      expect(saveSpy).toHaveBeenCalledTimes(1);
      const vault = (saveSpy.mock.calls[0][0] as any).vault;
      expect((saveSpy.mock.calls[0][0] as any).scanId).toBe(BILL_READ.scanId);
      expect(vault.category).toBe('WARRANTIES_BILLS');
      expect(vault.title).toBe('TGSPDCL Electricity Bill');
      expect(vault.hasExpiry).toBe(false);
      expect(vault.dueOn).toBeUndefined();
      expect(vault.notes).toBe('Number: 042827142\nName on document: VASEPALLY SRINIVASU REDDY');
      await ReactTestRenderer.act(async () => r.unmount());
    });

    it('Save to Family Vault keeps the due date the server read, with reminders', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockResolvedValue({
        ...BILL_READ,
        vaultPrefill: { recommended: true, title: 'TGSPDCL Electricity Bill', hasExpiry: true, dueOn: '2026-12-28' },
      } as any);
      const saveSpy = jest.spyOn(documentsServices, 'saveDocument').mockResolvedValue({ success: true } as any);
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} onOpenVault={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      await pressByLabel(r, 'Open in Family Vault');
      await flush();
      const vault = (saveSpy.mock.calls[0][0] as any).vault;
      expect(vault.hasExpiry).toBe(true);
      expect(vault.dueOn).toBe('2026-12-28');
      expect(vault.reminderLeadDays).toEqual([30, 7]);
      await ReactTestRenderer.act(async () => r.unmount());
    });

    it('shows only the last 4 digits of an ID number', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockResolvedValue({
        ...BILL_READ,
        documentTitle: 'Aadhaar',
        documentInfo: { type: 'AADHAAR', number: '123456789012', nameOnDocument: 'ASHA RAO' },
      } as any);
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      const texts = allTexts(r);
      expect(texts).toContain('No. •••• 9012');
      expect(texts.some((t) => typeof t === 'string' && t.includes('123456789012'))).toBe(false);
      expect(texts).toContain('Aadhaar · Photo · Not saved yet');
      await ReactTestRenderer.act(async () => r.unmount());
    });

    it('when the server says FOUND but sends no items, says the details could not load (not "Nothing to add")', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockResolvedValue({
        ...BILL_READ,
        status: 'FOUND',
      } as any);
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      const texts = allTexts(r);
      expect(texts).toContain('Couldn’t load the details');
      expect(texts).not.toContain('Nothing to add');
      expect(texts).toContain('Save to Family Vault');
      expect(texts).toContain('Add a task anyway');
      await ReactTestRenderer.act(async () => r.unmount());
    });

    it('lists the Vault’s own categories on the found-items screen and picks Bills for a bill', async () => {
      jest.spyOn(documentsServices, 'readDocument').mockResolvedValue({
        ...BILL_READ,
        status: 'FOUND',
        items: [{ id: 'i1', kind: 'TASK', title: 'Pay bill', date: '2026-12-28', confidence: 'HIGH' }],
      } as any);
      const r = await renderWithProvider(
        <ScanDocumentModal visible onClose={jest.fn()} onItemsAdded={jest.fn()} uploadedFile={PHOTO} />,
      );
      await flush();
      const chips = r.root
        .findAllByType(TouchableOpacity)
        .filter((t) => String(t.props.accessibilityLabel || '').startsWith('Vault category '));
      expect(chips.map((c) => c.props.accessibilityLabel)).toEqual([
        'Vault category Documents',
        'Vault category Insurance',
        'Vault category Bills & warranties',
        'Vault category Home assets',
      ]);
      const selected = chips.filter((c) => c.props.accessibilityState?.selected);
      expect(selected.map((c) => c.props.accessibilityLabel)).toEqual(['Vault category Bills & warranties']);
      await ReactTestRenderer.act(async () => r.unmount());
    });
  });
});
