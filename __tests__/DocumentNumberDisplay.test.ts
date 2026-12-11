import {
  buildAadhaarPayload,
  buildInsurancePayload,
  buildPassportPayload,
  formatDocumentNumberForDisplay,
  isMaskedDocNumber,
} from '../src/screens/completeProfileScreens/importantDocmentsScreens/documentPayloadUtils';

describe('formatDocumentNumberForDisplay', () => {
  it('shows a full number from the backend as is', () => {
    expect(formatDocumentNumberForDisplay('M1234567', '4567')).toEqual({ text: 'M1234567', isMasked: false });
  });

  it('keeps a number the backend masked hidden', () => {
    expect(formatDocumentNumberForDisplay('XXXX4567', '4567')).toEqual({ text: '•••• •••• 4567', isMasked: true });
  });

  it('falls back to last 4 only when no number came', () => {
    expect(formatDocumentNumberForDisplay(undefined, '4567')).toEqual({ text: '•••• •••• 4567', isMasked: true });
    expect(formatDocumentNumberForDisplay('', '')).toEqual({ text: '•••• •••• ----', isMasked: true });
  });
});

describe('editing a document whose number came masked', () => {
  it('recognises masked numbers only', () => {
    expect(isMaskedDocNumber('XXXXXXXX4567')).toBe(true);
    expect(isMaskedDocNumber('•••• •••• 4567')).toBe(true);
    expect(isMaskedDocNumber('K1234567')).toBe(false);
    expect(isMaskedDocNumber('ABCPX1234F')).toBe(false);
    expect(isMaskedDocNumber('4567')).toBe(false);
  });

  it('leaves the number out so the stored one is kept', () => {
    expect((buildPassportPayload({ passportNumber: 'XXXX4567' } as any) as any).number).toBeUndefined();
    expect((buildInsurancePayload({ policyNumber: 'XXXXXXXX9012' } as any) as any).number).toBeUndefined();
    expect((buildAadhaarPayload({ aadhaarNumber: '•••• •••• 9012' } as any) as any).number).toBeUndefined();
    expect((buildPassportPayload({ passportNumber: 'k1234567' } as any) as any).number).toBe('K1234567');
  });
});
