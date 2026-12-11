import {
  buildVaccineItemPayload,
  toLocalIsoDate,
} from '../src/screens/completeProfileScreens/innerScreens/vaccinationPayloadUtils';

const form = {
  vaccineName: 'Polio',
  dose: 'Dose 1',
  dateGiven: '10 Dec 2026',
  nextDue: 'Dec 2026',
  remindMe: false,
};

describe('vaccine next due', () => {
  it('sends the exact day picked, not the 1st of the shown month', () => {
    const payload = buildVaccineItemPayload(form, { nextDueOn: '2026-12-24' });
    expect(payload.nextDueOn).toBe('2026-12-24');
    expect(payload.doses[0].givenOn).toBe('2026-12-10');
  });

  it('still reads a typed month when no day was picked', () => {
    expect(buildVaccineItemPayload(form).nextDueOn).toBe('2026-12-01');
  });

  it('formats a date in local time', () => {
    expect(toLocalIsoDate(new Date(2026, 11, 10, 23, 30))).toBe('2026-12-10');
    expect(toLocalIsoDate(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  });
});

describe('editing a saved vaccine', () => {
  const saved = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'fjhvdskfsvkV',
    dose: 'DOSE_1',
    nextDueOn: '2026-12-29T00:00:00.000Z',
    reminderLeadDays: [14],
    remindMemberIds: ['22222222-2222-4222-8222-222222222222'],
    doses: [
      { id: '33333333-3333-4333-8333-333333333333', dose: 'DOSE_1', givenOn: '2026-12-10T00:00:00.000Z', givenAt: 'Shivam clinic', batchNumber: 'B12', certificateFileName: 'cert.jpg' },
      { id: '44444444-4444-4444-8444-444444444444', dose: 'DOSE_1', givenOn: '2025-12-10T00:00:00.000Z' },
    ],
  };

  it('fills the form with every saved detail of the newest dose', () => {
    const { isApiVaccineRecord, mapApiVaccineToForm } = require('../src/screens/completeProfileScreens/innerScreens/vaccinationPayloadUtils');
    expect(isApiVaccineRecord(saved)).toBe(true);
    expect(isApiVaccineRecord({ vaccineName: 'Influenza' })).toBe(false);
    const { form, doseId, nextDueOn } = mapApiVaccineToForm(saved);
    expect(form).toMatchObject({
      id: saved.id,
      vaccineName: 'fjhvdskfsvkV',
      dose: 'Dose 1',
      dateGiven: '10 Dec 2026',
      givenAt: 'Shivam clinic',
      batchNumber: 'B12',
      certificateName: 'cert.jpg',
      nextDue: 'Dec 2026',
      remindMe: true,
      remindTiming: '2 weeks before',
      remindMemberIds: saved.remindMemberIds,
    });
    expect(doseId).toBe('33333333-3333-4333-8333-333333333333');
    expect(nextDueOn).toBe('2026-12-29');
  });

  it('saves onto the same vaccine and dose instead of adding a new dose', () => {
    const { mapApiVaccineToForm } = require('../src/screens/completeProfileScreens/innerScreens/vaccinationPayloadUtils');
    const { form, doseId, nextDueOn } = mapApiVaccineToForm(saved);
    const payload = buildVaccineItemPayload({ ...form, givenAt: 'New clinic' }, { id: form.id, doseId, nextDueOn });
    expect(payload.id).toBe(saved.id);
    expect(payload.doses).toEqual([
      expect.objectContaining({ id: doseId, givenOn: '2026-12-10', givenAt: 'New clinic' }),
    ]);
    expect(payload.nextDueOn).toBe('2026-12-29');
  });

  it('clears the saved reminder when Remind me is turned off while editing', () => {
    const payload = buildVaccineItemPayload(
      { vaccineName: 'X', dose: 'Dose 1', dateGiven: '10 Dec 2026', remindMe: false },
      { clearRemindersWhenOff: true },
    );
    expect(payload.reminderLeadDays).toEqual([]);
  });
});

describe('Add measurement "Last time"', () => {
  const { describeLastMeasurement } = require('../src/screens/completeProfileScreens/innerScreens/vaccinationPayloadUtils');

  it('shows nothing on the first measurement', () => {
    expect(describeLastMeasurement([])).toBe('');
    expect(describeLastMeasurement(undefined)).toBe('');
  });

  it('shows the newest saved measurement', () => {
    const growth = [
      { heightCm: 120, weightKg: 22, measuredOn: '2026-01-05T00:00:00.000Z' },
      { heightCm: 132, weightKg: 28, measuredOn: '2026-10-12T00:00:00.000Z' },
    ];
    expect(describeLastMeasurement(growth)).toBe('Last time: 132 cm and 28 kg on 12 Oct 2026.');
  });

  it('shows only what was measured', () => {
    expect(describeLastMeasurement([{ weightKg: 28, measuredOn: '2026-10-12' }])).toBe('Last time: 28 kg on 12 Oct 2026.');
  });
});

describe('duplicate milestones', () => {
  const { findDuplicateMilestone } = require('../src/screens/completeProfileScreens/innerScreens/vaccinationPayloadUtils');
  const saved = [{ id: 'm1', title: 'First steps', achievedOn: '2026-12-10T00:00:00.000Z' }];

  it('finds the same title on the same day, ignoring case and spaces', () => {
    expect(findDuplicateMilestone(saved, { title: '  first   STEPS ', achievedOn: '2026-12-10' })).toBeTruthy();
  });

  it('allows the same title on another day, or a different title', () => {
    expect(findDuplicateMilestone(saved, { title: 'First steps', achievedOn: '2026-12-11' })).toBeUndefined();
    expect(findDuplicateMilestone(saved, { title: 'First word', achievedOn: '2026-12-10' })).toBeUndefined();
  });

  it('does not flag the milestone being edited', () => {
    expect(findDuplicateMilestone(saved, { id: 'm1', title: 'First steps', achievedOn: '2026-12-10' })).toBeUndefined();
  });
});
