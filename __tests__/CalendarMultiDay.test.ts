import { eventOccursOn } from '../src/screens/mainScreens/calendarScreen/calendarApiHelpers';

describe('multi-day events (trips) on the calendar', () => {
  const trip = { date: '2026-12-19', endDate: '2026-12-22' };

  it('a 4-day trip shows on all four days, not only the first', () => {
    expect(['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'].every((d) => eventOccursOn(trip, d))).toBe(true);
    expect(eventOccursOn(trip, '2026-12-18')).toBe(false);
    expect(eventOccursOn(trip, '2026-12-23')).toBe(false);
  });

  it('a trip across the month end shows in both months', () => {
    const t = { date: '2026-12-30', endDate: '2027-01-02' };
    expect(eventOccursOn(t, '2026-12-31')).toBe(true);
    expect(eventOccursOn(t, '2027-01-01')).toBe(true);
  });

  it('a one-day event, or one without an end date, shows only on its day', () => {
    expect(eventOccursOn({ date: '2026-12-19', endDate: '2026-12-19' }, '2026-12-19')).toBe(true);
    expect(eventOccursOn({ date: '2026-12-19' }, '2026-12-20')).toBe(false);
    expect(eventOccursOn({ date: '2026-12-19T10:00:00Z', endDate: '2026-12-20T09:00:00Z' }, '2026-12-20')).toBe(true);
    expect(eventOccursOn({ date: '' }, '2026-12-19')).toBe(false);
  });
});
