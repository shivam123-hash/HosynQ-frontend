import {
  buildPassportPayload,
  mapDocToPassportFormData,
} from '../src/screens/completeProfileScreens/importantDocmentsScreens/documentPayloadUtils';
import { expiryAfterRenewal } from '../src/screens/completeProfileScreens/importantDocmentsScreens/AddPassportScreen';

describe('passport renewal (renewedOn)', () => {
  it('moves the expiry to 10 years after the renewal day', () => {
    const e = expiryAfterRenewal(new Date(2026, 0, 10));
    expect([e.getFullYear(), e.getMonth(), e.getDate()]).toEqual([2036, 0, 10]);
    const leap = expiryAfterRenewal(new Date(2028, 1, 29));
    expect([leap.getFullYear(), leap.getMonth(), leap.getDate()]).toEqual([2038, 1, 28]);
  });

  it('sends renewedOn with the new expiry when editing', () => {
    const payload = buildPassportPayload(
      { fullName: 'Priya', issueDate: '22 Aug 2017', expiryDate: '10 Jan 2036', renewedDate: '10 Jan 2026' },
      'doc-1'
    );
    expect(payload.renewedOn).toBe('2026-01-10');
    expect(payload.expiresOn).toBe('2036-01-10');
    expect(payload.id).toBe('doc-1');
  });

  it('never sends renewedOn for a new passport', () => {
    const payload = buildPassportPayload({ fullName: 'Priya', renewedDate: '10 Jan 2026' });
    expect(payload).not.toHaveProperty('renewedOn');
  });

  it('reads renewedOn back into the form', () => {
    const form = mapDocToPassportFormData({ renewedOn: '2026-01-10', expiresOn: '2036-01-10' });
    expect(form?.renewedDate).toBe('10 Jan 2026');
  });
});
