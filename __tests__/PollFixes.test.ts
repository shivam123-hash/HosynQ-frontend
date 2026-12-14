import {
  buildClosePresets,
  buildLocalCloseIso,
} from '../src/screens/mainScreens/familyPulse/CreatePollModal';
import {
  buildPollEventPayload,
  validatePollEventForm,
  PollEventForm,
} from '../src/screens/mainScreens/familyPulse/SchedulePollEventModal';

const ME = '20646ceb-5cc6-4e2f-8634-a1fed2a5c74d';
const KID = '30646ceb-5cc6-4e2f-8634-a1fed2a5c74d';

const baseForm = (over: Partial<PollEventForm> = {}): PollEventForm => ({
  title: 'Picnic at the park',
  notes: 'From the family poll',
  location: 'City Park',
  category: 'FAMILY',
  forMemberId: ME,
  isAllDay: false,
  startsOn: '2026-11-29',
  startTime: '10:00',
  endsOn: '2026-11-29',
  endTime: '14:00',
  repeatText: 'Doesn’t repeat',
  remindersText: '1 day before',
  inviteeMemberIds: [KID, 'not-a-uuid'],
  askToConfirm: false,
  remindInvitees: true,
  ...over,
});

describe('poll close presets', () => {
  it('are relative to the moment the sheet opens, not fixed at 8 PM', () => {
    const now = new Date(2026, 11, 14, 14, 8, 30);
    const [none, in1, in3, in7] = buildClosePresets(now);
    expect(none.iso).toBe('');
    const t1 = new Date(in1.iso);
    expect(t1.getDate()).toBe(15);
    expect(t1.getHours()).toBe(14);
    expect(t1.getMinutes()).toBe(8);
    expect(in1.label).toBe('Tomorrow · 2:08 PM');
    expect(new Date(in3.iso).getDate()).toBe(17);
    expect(new Date(in7.iso).getDate()).toBe(21);
    expect(in7.label).toContain('2:08 PM');
  });

  it('custom picker keeps the chosen time in local time', () => {
    const iso = buildLocalCloseIso('2026-12-20', '9:30 AM')!;
    const d = new Date(iso);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([
      2026, 11, 20, 9, 30,
    ]);
    expect(new Date(buildLocalCloseIso('2026-12-20', '12:15 AM')!).getHours()).toBe(0);
  });
});

describe('poll → calendar payload', () => {
  it('matches the backend create-event shape for a timed event', () => {
    expect(buildPollEventPayload(baseForm())).toEqual({
      title: 'Picnic at the park',
      notes: 'From the family poll',
      location: 'City Park',
      category: 'FAMILY',
      forMemberId: ME,
      startsOn: '2026-11-29',
      startTime: '10:00',
      endsOn: '2026-11-29',
      endTime: '14:00',
      inviteeMemberIds: [KID],
      askToConfirm: false,
      reminders: ['ONE_DAY_BEFORE'],
      remindInvitees: true,
      sourceLabel: 'Family poll',
    });
  });

  it('sends repeat and several reminders', () => {
    const p = buildPollEventPayload(
      baseForm({ repeatText: 'Every week', remindersText: '1 day before · 2 hours before' })
    );
    expect(p.repeat).toBe('WEEKLY');
    expect(p.repeatDays).toBeUndefined();
    expect(p.reminders).toEqual(['ONE_DAY_BEFORE', 'TWO_HOURS_BEFORE']);
    expect(p.customReminderTime).toBeUndefined();
  });

  it('turns "Every weekday" into CUSTOM Mon–Fri', () => {
    const p = buildPollEventPayload(baseForm({ repeatText: 'Every weekday' }));
    expect(p.repeat).toBe('CUSTOM');
    expect(p.repeatDays).toEqual(['MON', 'TUE', 'WED', 'THU', 'FRI']);
  });

  it('all-day events drop times and map "On the day" to a CUSTOM 09:00 reminder', () => {
    const p = buildPollEventPayload(
      baseForm({ isAllDay: true, remindersText: 'On the day (9:00 AM) · 1 week before' })
    );
    expect(p.startTime).toBeUndefined();
    expect(p.endTime).toBeUndefined();
    expect(p.reminders).toEqual(['ONE_WEEK_BEFORE', 'CUSTOM']);
    expect(p.customReminderTime).toBe('09:00');
  });

  it('rejects an end before the start', () => {
    expect(validatePollEventForm(baseForm({ endTime: '09:00' }))).toMatch(/end time/);
    expect(validatePollEventForm(baseForm({ endsOn: '2026-11-28' }))).toMatch(/end date/);
    expect(validatePollEventForm(baseForm({ title: '  ' }))).toMatch(/title/);
    expect(validatePollEventForm(baseForm())).toBeNull();
  });
});
