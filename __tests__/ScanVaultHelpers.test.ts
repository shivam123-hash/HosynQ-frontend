import {
  buildScanVaultNotes,
  displayDocNumber,
  docTypeLabel,
  scanVaultCategoryLabel,
  vaultCategoryForDocType,
} from '../src/screens/mainScreens/addFlow/scanVaultHelpers';

describe('scanVaultHelpers', () => {
  it('files each document type under the Vault category its screens list', () => {
    expect(vaultCategoryForDocType('BILL')).toBe('WARRANTIES_BILLS');
    expect(vaultCategoryForDocType('WARRANTY')).toBe('WARRANTIES_BILLS');
    expect(vaultCategoryForDocType('RECEIPT')).toBe('WARRANTIES_BILLS');
    expect(vaultCategoryForDocType('INSURANCE')).toBe('INSURANCE');
    expect(vaultCategoryForDocType('PASSPORT')).toBe('DOCUMENTS');
    expect(vaultCategoryForDocType('OTHER')).toBe('DOCUMENTS');
    expect(vaultCategoryForDocType(undefined)).toBe('DOCUMENTS');
  });

  it('labels types and categories for people', () => {
    expect(docTypeLabel('BILL')).toBe('Bill');
    expect(docTypeLabel('driving_licence')).toBe('Driving licence');
    expect(docTypeLabel('OTHER')).toBeNull();
    expect(scanVaultCategoryLabel('WARRANTIES_BILLS')).toBe('Bills & warranties');
    expect(scanVaultCategoryLabel('UNKNOWN')).toBe('Documents');
  });

  it('shows a bill number in full and an ID number by its last 4 digits', () => {
    expect(displayDocNumber('BILL', '042827142')).toBe('042827142');
    expect(displayDocNumber('PAN', 'ABCDE1234F')).toBe('•••• 234F');
    expect(displayDocNumber('PASSPORT', '')).toBeNull();
  });

  it('builds Vault notes from the number, name and server summary', () => {
    expect(buildScanVaultNotes({ number: '042827142', nameOnDocument: 'A B' }, 'Pay by 28 Dec')).toBe(
      'Number: 042827142\nName on document: A B\nPay by 28 Dec',
    );
    expect(buildScanVaultNotes(null, '')).toBeUndefined();
    expect(buildScanVaultNotes({ number: 'x' }, 'y'.repeat(2000))!.length).toBe(1000);
  });
});
