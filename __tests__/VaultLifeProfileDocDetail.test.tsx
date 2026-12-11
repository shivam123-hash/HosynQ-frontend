import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';

import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// The Vault reads a Life Profile document from GET life-profile?section=documents&documentId=.
const mockGetDocumentDetail = jest.fn();
const mockDeleteDocument = jest.fn();
jest.mock('../src/services/lifeProfileServices', () => ({
  __esModule: true,
  default: {
    getDocumentDetail: (...args: any[]) => mockGetDocumentDetail(...args),
    deleteDocument: (...args: any[]) => mockDeleteDocument(...args),
  },
}));
// The Life Profile editor must not open from the Vault any more.
const mockImportantDocs = jest.fn((_props: any) => null);
jest.mock(
  '../src/screens/completeProfileScreens/importantDocmentsScreens/ImportantDocumentsScreen',
  () => ({ __esModule: true, default: (props: any) => mockImportantDocs(props) }),
);

import vaultReducer from '../src/redux/features/vault/vaultSlice';
import { VaultItemDetailScreen } from '../src/screens/mainScreens/familyVault/VaultItemDetailScreen';
import { FamilyVaultScreen } from '../src/screens/mainScreens/familyVault/FamilyVaultScreen';

const MEMBER = '33333333-3333-4333-8333-333333333301';
const DOC = '44444444-4444-4444-8444-444444444401';

const makeStore = () =>
  configureStore({
    reducer: {
      vault: vaultReducer,
      family: (
        s = { basicFamilyData: { members: [{ memberId: MEMBER, fullName: 'Priya negi', isYou: true }] } },
      ) => s,
    },
  });

const renderUI = (ui: React.ReactElement) =>
  ReactTestRenderer.create(
    <Provider store={makeStore()}>
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
      >
        {ui}
      </SafeAreaProvider>
    </Provider>,
  );

const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).map((n) =>
    Array.isArray(n.props.children) ? n.props.children.join('') : String(n.props.children ?? ''),
  );

const passportDetail = (overrides: any = {}, canEdit = true) => ({
  success: true,
  privacy: { canEdit },
  data: {
    documents: {
      id: DOC,
      type: 'PASSPORT',
      ownerMemberId: MEMBER,
      visibility: 'EVERYONE',
      number: 'K1234567',
      nameOnDocument: 'PRIYA NEGI',
      issuedOn: '2017-08-22',
      issuedAt: 'Delhi',
      expiresOn: '2027-08-21',
      reminderLeadDays: [180, 30],
      remindMemberIds: [MEMBER],
      autoRenewalTask: true,
      fileName: 'passport.jpg',
      fileUrl: 'https://files.example/passport.jpg',
      ...overrides,
    },
  },
});

const flush = async () => {
  await ReactTestRenderer.act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe('Vault opens Life Profile documents on its own read-only screen', () => {
  beforeEach(() => {
    mockImportantDocs.mockClear();
    mockGetDocumentDetail.mockReset();
    mockDeleteDocument.mockReset();
  });

  it.each([
    ['the overdue alert (View)', { source: 'LIFE_PROFILE', id: DOC, group: 'PASSPORT', title: "Priya negi's Passport", memberId: MEMBER }],
    ['Recently added', { source: 'LIFE_PROFILE', id: DOC, group: 'PASSPORT', title: "Priya negi's Passport", addedBy: { id: MEMBER, fullName: 'Priya negi' } }],
    ['Documents & renewals', { source: 'LIFE_PROFILE', id: DOC, type: 'PASSPORT', memberId: MEMBER, memberName: 'Priya negi', last4: '4567' }],
  ])('from %s', async (_from, item) => {
    mockGetDocumentDetail.mockResolvedValue(passportDetail());
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = renderUI(<VaultItemDetailScreen item={item as any} onBack={jest.fn()} />);
    });
    await flush();

    expect(mockImportantDocs).not.toHaveBeenCalled();
    expect(mockGetDocumentDetail).toHaveBeenCalledTimes(1);
    expect(mockGetDocumentDetail).toHaveBeenCalledWith(MEMBER, DOC);
    const all = texts(r);
    expect(all).toContain("Priya negi's passport");
    expect(all).toContain('K1234567');
    expect(all).toContain('22 Aug 2017 · Delhi');
    expect(all).toContain('6 months, 1 month');
    expect(all).toContain('Everyone');
    // The owner may edit (through the Life Profile form) and delete it.
    expect(all).toContain('Edit');
    expect(all).toContain('Delete');
  });

  it('keeps a number the backend masked hidden', async () => {
    mockGetDocumentDetail.mockResolvedValue(passportDetail({ number: 'XXXXXXXX4567' }));
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = renderUI(<VaultItemDetailScreen item={{ source: 'LIFE_PROFILE', id: DOC, type: 'PASSPORT', memberId: MEMBER } as any} />);
    });
    await flush();
    expect(texts(r)).toContain('•••• •••• 4567');
    expect(texts(r)).not.toContain('K1234567');
  });

  it('shows Delete only to the owner or guardian', async () => {
    mockGetDocumentDetail.mockResolvedValue(passportDetail({}, false));
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = renderUI(<VaultItemDetailScreen item={{ source: 'LIFE_PROFILE', id: DOC, type: 'PASSPORT', memberId: MEMBER } as any} />);
    });
    await flush();
    expect(texts(r)).not.toContain('Delete document');
  });

  it('deletes the document after confirming and goes back', async () => {
    mockGetDocumentDetail.mockResolvedValue(passportDetail());
    mockDeleteDocument.mockResolvedValue({ success: true });
    const onBack = jest.fn();
    const onDeleted = jest.fn();
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = renderUI(
        <VaultItemDetailScreen
          item={{ source: 'LIFE_PROFILE', id: DOC, type: 'PASSPORT', memberId: MEMBER } as any}
          onBack={onBack}
          onDeleted={onDeleted}
        />,
      );
    });
    await flush();
    const deleteBtn = r.root.find((n) => n.props.accessibilityLabel === 'Delete document' && typeof n.props.onPress === 'function');
    await ReactTestRenderer.act(async () => deleteBtn.props.onPress());
    const confirm = r.root
      .findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'Delete')
      .pop()!;
    await ReactTestRenderer.act(async () => {
      await confirm.props.onPress();
    });
    await flush();
    expect(mockDeleteDocument).toHaveBeenCalledWith(DOC);
    expect(onDeleted).toHaveBeenCalledWith(DOC);
    expect(onBack).toHaveBeenCalled();
  });
});

describe('Vault edits a Life Profile document through its form', () => {
  beforeEach(() => {
    mockImportantDocs.mockClear();
    mockGetDocumentDetail.mockReset();
  });

  it('opens the prefilled form and reloads the document after it closes', async () => {
    mockGetDocumentDetail.mockResolvedValue(passportDetail());
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = renderUI(<VaultItemDetailScreen item={{ source: 'LIFE_PROFILE', id: DOC, type: 'PASSPORT', memberId: MEMBER } as any} />);
    });
    await flush();
    const edit = r.root.find((n) => n.props.accessibilityLabel === 'Edit document' && typeof n.props.onPress === 'function');
    await ReactTestRenderer.act(async () => edit.props.onPress());
    expect(mockImportantDocs).toHaveBeenLastCalledWith(
      expect.objectContaining({
        memberId: MEMBER,
        initialEditDocument: expect.objectContaining({ id: DOC, number: 'K1234567', issuedAt: 'Delhi' }),
      }),
    );

    const { onBack } = mockImportantDocs.mock.calls[mockImportantDocs.mock.calls.length - 1][0];
    mockGetDocumentDetail.mockResolvedValue(passportDetail({ issuedAt: 'Mumbai' }));
    await ReactTestRenderer.act(async () => onBack());
    await flush();
    expect(mockGetDocumentDetail).toHaveBeenCalledTimes(2);
    expect(texts(r)).toContain('22 Aug 2017 · Mumbai');
  });

  it('hands the full document to the edit screen when a navigator opens it', async () => {
    mockGetDocumentDetail.mockResolvedValue(passportDetail());
    const onEditLifeProfileDoc = jest.fn();
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = renderUI(
        <VaultItemDetailScreen
          item={{ source: 'LIFE_PROFILE', id: DOC, type: 'PASSPORT', memberId: MEMBER } as any}
          onEditLifeProfileDoc={onEditLifeProfileDoc}
        />,
      );
    });
    await flush();
    const edit = r.root.find((n) => n.props.accessibilityLabel === 'Edit document' && typeof n.props.onPress === 'function');
    await ReactTestRenderer.act(async () => edit.props.onPress());
    expect(onEditLifeProfileDoc).toHaveBeenCalledWith({
      memberId: MEMBER,
      document: expect.objectContaining({ id: DOC, type: 'PASSPORT', number: 'K1234567' }),
    });
    expect(mockImportantDocs).not.toHaveBeenCalled();
  });

  it('has no Edit for someone who may only view it', async () => {
    mockGetDocumentDetail.mockResolvedValue(passportDetail({}, false));
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = renderUI(<VaultItemDetailScreen item={{ source: 'LIFE_PROFILE', id: DOC, type: 'PASSPORT', memberId: MEMBER } as any} />);
    });
    await flush();
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Edit document')).toHaveLength(0);
  });
});

describe('Vault home counts Life Profile documents from their groups', () => {
  it('adds up each type group instead of counting groups', () => {
    const home: any = {
      success: true,
      familySize: 3,
      categories: [],
      lifeProfileDocuments: [
        { type: 'PASSPORT', count: 3, members: 3, withFile: 2, dueCount: 1 },
        { type: 'AADHAAR', count: 2, members: 2, withFile: 1, dueCount: 0 },
      ],
      overdue: [],
      upcoming: [],
      recent: [],
    };
    let r!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      r = renderUI(<FamilyVaultScreen onBack={jest.fn()} homeOverride={home} />);
    });
    const all = texts(r);
    expect(all).toContain('5 docs · 1 renewing');
    expect(all).toContain('3 files attached');
  });
});

describe('Documents & renewals passes Life Profile documents to the detail screen', () => {
  it('sends the document with its source and owner when tapped', () => {
    const { DocumentsRenewalsScreen } = require('../src/screens/mainScreens/familyVault');
    const { Provider } = require('react-redux');
    const { configureStore } = require('@reduxjs/toolkit');
    const vaultReducer = require('../src/redux/features/vault/vaultSlice').default;
    const { SafeAreaProvider } = require('react-native-safe-area-context');
    const store = configureStore({
      reducer: { vault: vaultReducer, family: (s = { basicFamilyData: null, myFamilyData: null }) => s },
    });
    const onSelectDoc = jest.fn();
    const docs = {
      success: true,
      familySize: 1,
      groups: [{ type: 'PASSPORT', label: 'Passports', count: 1 }],
      documents: [
        { id: DOC, type: 'PASSPORT', memberId: MEMBER, memberName: 'Priya negi', expiresOn: '2023-01-01', daysRemaining: -1439, isExpired: true },
      ],
    };
    let r!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      r = ReactTestRenderer.create(
        <Provider store={store}>
          <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
            <DocumentsRenewalsScreen onBack={jest.fn()} onSelectDoc={onSelectDoc} lifeProfileDocsOverride={docs} identityItemsOverride={[]} />
          </SafeAreaProvider>
        </Provider>,
      );
    });
    const row = r.root
      .findAll((n) => typeof n.props.onPress === 'function' && n.findAll((c) => c.type === Text && c.props.children === "Priya negi's passport").length > 0)
      .pop()!;
    ReactTestRenderer.act(() => row.props.onPress());
    expect(onSelectDoc).toHaveBeenCalledWith(
      expect.objectContaining({ id: DOC, source: 'LIFE_PROFILE', memberId: MEMBER }),
    );
  });
});

describe('A document added from the Vault edits through the Vault API', () => {
  it('opens its edit form and saves with PATCH /vault/items/:id', async () => {
    mockGetDocumentDetail.mockReset();
    const vaultServices = require('../src/services/vaultServices').default;
    const VAULT_ID = '55555555-5555-4555-8555-555555555501';
    const vaultDoc = {
      id: VAULT_ID,
      source: 'VAULT',
      category: 'DOCUMENTS',
      title: 'Car RC',
      canEdit: true,
      visibility: 'ADULTS',
      memberId: MEMBER,
      hasExpiry: false,
    };
    const updateSpy = jest
      .spyOn(vaultServices, 'updateVaultItem')
      .mockResolvedValue({ success: true, item: { ...vaultDoc, title: 'Car RC (new)' } });

    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = renderUI(<VaultItemDetailScreen item={vaultDoc as any} onBack={jest.fn()} />);
    });
    // Not a Life Profile document: no Life Profile read, its own Vault detail.
    expect(mockGetDocumentDetail).not.toHaveBeenCalled();

    const edit = r.root
      .findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'Edit details')
      .pop()!;
    await ReactTestRenderer.act(async () => edit.props.onPress());

    const titleInput = r.root.findAll((n) => n.props.value === 'Car RC' && typeof n.props.onChangeText === 'function').pop()!;
    await ReactTestRenderer.act(async () => titleInput.props.onChangeText('Car RC (new)'));
    const save = r.root
      .findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === 'Save Vault item')
      .pop()!;
    await ReactTestRenderer.act(async () => {
      await save.props.onPress();
    });
    await flush();

    expect(updateSpy).toHaveBeenCalledWith(VAULT_ID, expect.objectContaining({ title: 'Car RC (new)', visibility: 'ADULTS' }));
    updateSpy.mockRestore();
  });
});
