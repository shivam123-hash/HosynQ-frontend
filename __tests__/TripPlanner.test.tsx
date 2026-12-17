import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  TripPlannerModal,
  TripsListModal,
  FindCommonDatesModal,
  TripDetailsModal,
  TripBookingsModal,
  AddTripBookingModal,
  TripPackingModal,
  mapApiTripToUiTrip,
} from '../src/screens/mainScreens/tasksScreen/components/tripPlanner';
import { INITIAL_TRIP_DATA } from '../src/__test_fixtures__/tripFixtures';
import { CommonDatesResponse } from '../src/services/tripServices';

const mockMetrics = {
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
  frame: { x: 0, y: 0, width: 375, height: 812 },
};

const renderWithProvider = async (component: React.ReactElement) => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={mockMetrics}>
        {component}
      </SafeAreaProvider>
    );
  });
  return renderer!;
};

const extractRenderedText = (renderer: ReactTestRenderer.ReactTestRenderer): string => {
  return renderer.root
    .findAllByType(Text)
    .map((n) => {
      const c = n.props.children;
      return Array.isArray(c) ? c.join('') : String(c ?? '');
    })
    .join(' | ');
};

describe('TripPlanner Components', () => {
  describe('TRP-01: TripPlannerModal', () => {
    it('renders trip plan overview at initial step correctly', async () => {
      const renderer = await renderWithProvider(
        <TripPlannerModal
          visible={true}
          tripData={INITIAL_TRIP_DATA}
          initialScreen="overview"
          onClose={jest.fn()}
          onOpenDates={jest.fn()}
          onOpenDetails={jest.fn()}
          onOpenBookings={jest.fn()}
          onOpenPacking={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).toContain('Trip plan');
      expect(str).toContain('VACATION PLANNER');
      expect(str).toContain('Jaipur, Rajasthan');
      expect(str).toContain('Find common dates');
      expect(str).toContain('Destination and trip event');
      expect(str).toContain('Bookings and reminders');
      expect(str).toContain('Packing list');
      expect(str).toContain('0 of 4 done');
      expect(str).toContain('Start');
    });

    it('renders trip plan overview when steps 1 & 2 are done', async () => {
      const renderer = await renderWithProvider(
        <TripPlannerModal
          visible={true}
          tripData={{
            ...INITIAL_TRIP_DATA,
            step1Done: true,
            step2Done: true,
          }}
          initialScreen="overview"
          onClose={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).toContain('2 of 4 done');
      expect(str).toContain('Done');
      expect(str).toContain('Manage bookings');
    });

    it('shows packing CTA when steps 1-3 are done and hides bottom CTA when all 4 steps are done', async () => {
      const allBookingsDone = INITIAL_TRIP_DATA.bookings.map((b) => ({
        ...b,
        isBooked: true,
        status: 'DONE' as const,
      }));
      const allPackingDone = INITIAL_TRIP_DATA.packingItems.map((p) => ({
        ...p,
        isPacked: true,
      }));

      const step3DoneRenderer = await renderWithProvider(
        <TripPlannerModal
          visible={true}
          tripData={{
            ...INITIAL_TRIP_DATA,
            step1Done: true,
            step2Done: true,
            bookings: allBookingsDone,
          }}
          initialScreen="overview"
          onClose={jest.fn()}
        />
      );
      const step3Str = extractRenderedText(step3DoneRenderer);
      expect(step3Str).toContain('3 of 4 done');
      expect(step3Str).toContain('Open packing list');

      const allDoneRenderer = await renderWithProvider(
        <TripPlannerModal
          visible={true}
          tripData={{
            ...INITIAL_TRIP_DATA,
            step1Done: true,
            step2Done: true,
            bookings: allBookingsDone,
            packingItems: allPackingDone,
          }}
          initialScreen="overview"
          onClose={jest.fn()}
        />
      );
      const allDoneStr = extractRenderedText(allDoneRenderer);
      expect(allDoneStr).toContain('4 of 4 done');
      expect(allDoneStr).not.toContain('Add bookings');
      expect(allDoneStr).not.toContain('Manage bookings');
      expect(allDoneStr).not.toContain('Open packing list');
    });

    it('hides edit and cancel options and shows Cancelled badge for cancelled trips', async () => {
      const renderer = await renderWithProvider(
        <TripPlannerModal
          visible={true}
          tripData={{
            ...INITIAL_TRIP_DATA,
            step1Done: true,
            step2Done: true,
            cancelledAt: '2026-11-27T06:00:00.000Z',
          }}
          initialScreen="overview"
          onClose={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).toContain('Cancelled');
      expect(str).not.toContain('Edit Trip Details');
      expect(str).not.toContain('Cancel Trip');
      expect(str).not.toContain('Add bookings');
      expect(str).not.toContain('Manage bookings');
      expect(renderer.root.findAllByProps({ accessibilityLabel: 'Trip options' })).toHaveLength(0);
    });

    it('renders themed AppDialog instead of native OS Alert when cancelling trip', async () => {
      const renderer = await renderWithProvider(
        <TripPlannerModal
          visible={true}
          tripData={INITIAL_TRIP_DATA}
          initialScreen="overview"
          onClose={jest.fn()}
        />
      );

      const menuBtn = renderer.root.findByProps({ accessibilityLabel: 'Trip options' });
      await ReactTestRenderer.act(() => {
        menuBtn.props.onPress();
      });

      const cancelMenuOption = renderer.root.findByProps({ accessibilityLabel: 'Cancel Trip' });
      await ReactTestRenderer.act(() => {
        cancelMenuOption.props.onPress();
      });

      const str = extractRenderedText(renderer);
      expect(str).toContain('Cancel trip?');
      expect(str).toContain('Cancel trip');
      expect(str).toContain('Keep trip');
    });
  });

  describe('TRP-02: FindCommonDatesModal', () => {
    it('renders availability heatmap matrix and API options without mock hardcoding', async () => {
      const sampleAvailability: CommonDatesResponse = {
        success: true,
        days: [
          '2026-12-01',
          '2026-12-02',
          '2026-12-03',
          '2026-12-04',
          '2026-12-05',
          '2026-12-06',
        ],
        members: [
          { memberId: 'm1', fullName: 'Priya', isYou: true, busyOn: ['2026-12-05'] },
          { memberId: 'm2', fullName: 'Rohan', isYou: false, busyOn: [] },
        ],
        options: [
          {
            startsOn: '2026-12-01',
            endsOn: '2026-12-04',
            days: 4,
            everyoneFree: true,
            busy: [],
          },
          {
            startsOn: '2026-12-03',
            endsOn: '2026-12-06',
            days: 4,
            everyoneFree: false,
            busy: ['Priya'],
          },
        ],
      };

      const renderer = await renderWithProvider(
        <FindCommonDatesModal
          visible={true}
          availabilityData={sampleAvailability}
          onClose={jest.fn()}
          onSelectDates={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).toContain('Find common dates');
      expect(str).toContain('Date window');
      expect(str).toContain('Next 14 days');
      expect(str).toContain('Trip length');
      expect(str).toContain('We checked everyone’s calendar. Green days are free.');
      expect(str).toContain('BEST OPTIONS');
      expect(str).toContain('Tue 1 – Fri 4 Dec');
      expect(str).toContain('Priya busy · 4 days');
      expect(str).toContain('Use 1–4 Dec');
    });
  });

  describe('TRP-02: Custom dates on Find common dates', () => {
    const availability: CommonDatesResponse = {
      success: true,
      days: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'],
      members: [{ memberId: 'm1', fullName: 'Priya', isYou: true, busyOn: [] }],
      options: [{ startsOn: '2026-12-01', endsOn: '2026-12-04', days: 4, everyoneFree: true, busy: [] }],
    };
    const byLabel = (renderer: any, label: string) =>
      renderer.root
        .findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
        .pop()!;

    it('shows a Custom dates option under the best options', async () => {
      const renderer = await renderWithProvider(
        <FindCommonDatesModal visible availabilityData={availability} onClose={jest.fn()} onSelectDates={jest.fn()} />
      );
      const str = extractRenderedText(renderer);
      expect(str).toContain('Custom dates');
      expect(str).toContain('Pick any 4 days on the calendar');
    });

    it('a start day on the calendar sends that many days straight back (same startsOn / endsOn)', async () => {
      const onSelectDates = jest.fn();
      const renderer = await renderWithProvider(
        <FindCommonDatesModal visible availabilityData={availability} onClose={jest.fn()} onSelectDates={onSelectDates} />
      );
      await ReactTestRenderer.act(async () => byLabel(renderer, 'Custom dates').props.onPress());
      const { AppCalendarDatePickerModal } = require('../src/components/AppCalendarDatePickerModal');
      const picker = renderer.root.findByType(AppCalendarDatePickerModal);
      expect(picker.props.visible).toBe(true);
      expect(picker.props.rangeDays).toBe(4);
      await ReactTestRenderer.act(async () =>
        picker.props.onConfirm(new Date(2027, 0, 10), '10 Jan 2027', '2027-01-10')
      );
      expect(onSelectDates).toHaveBeenCalledWith(expect.any(String), {
        startsOn: '2027-01-10',
        endsOn: '2027-01-13',
        days: 4,
      });
    });
  });

  describe('Calendar: N days in a row from the tapped day', () => {
    const { AppCalendarDatePickerModal } = require('../src/components/AppCalendarDatePickerModal');
    const tap = (renderer: any, label: string) =>
      ReactTestRenderer.act(async () => {
        renderer.root
          .findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
          .pop()!
          .props.onPress();
      });

    it('highlights the run, and Done returns its first day', async () => {
      const onConfirm = jest.fn();
      const renderer = await renderWithProvider(
        <AppCalendarDatePickerModal
          visible
          initialDate="2099-03-01"
          rangeDays={4}
          minimumDate={new Date(2099, 2, 1)}
          maximumDate={new Date(2099, 11, 31)}
          onConfirm={onConfirm}
          onClose={jest.fn()}
        />
      );
      await tap(renderer, '10 March 2099');
      expect(extractRenderedText(renderer)).toContain('10 Mar 2099 – 13 Mar 2099');
      await tap(renderer, 'Done');
      expect(onConfirm).toHaveBeenCalledWith(expect.any(Date), '10 Mar 2099', '2099-03-10');
    });

    it('a start whose run would pass the last allowed day is ignored', async () => {
      const onConfirm = jest.fn();
      const renderer = await renderWithProvider(
        <AppCalendarDatePickerModal
          visible
          initialDate="2099-03-01"
          rangeDays={4}
          minimumDate={new Date(2099, 2, 1)}
          maximumDate={new Date(2099, 2, 30)}
          onConfirm={onConfirm}
          onClose={jest.fn()}
        />
      );
      await tap(renderer, '29 March 2099');
      await tap(renderer, 'Done');
      expect(onConfirm).toHaveBeenCalledWith(expect.any(Date), '1 Mar 2099', '2099-03-01');
    });
  });

  describe('TRP-03: TripDetailsModal', () => {
    it('renders trip details inputs and calendar preview', async () => {
      const renderer = await renderWithProvider(
        <TripDetailsModal
          visible={true}
          tripData={INITIAL_TRIP_DATA}
          onClose={jest.fn()}
          onSaveTrip={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).toContain('Trip details');
      expect(str).toContain('Where are you going?');
      expect(str).toContain('Dates');
      expect(str).toContain('LEAVE');
      expect(str).toContain('RETURN');
      expect(str).toContain('Who’s going?');
      expect(str).toContain('Add to the family calendar');
      expect(str).toContain('PREVIEW');
      expect(str).toContain('Travel');
      expect(str).toContain('Save trip');
    });
  });

  describe('TRP-04: TripBookingsModal & AddTripBookingModal', () => {
    it('renders bookings and documents list', async () => {
      const renderer = await renderWithProvider(
        <TripBookingsModal
          visible={true}
          bookings={INITIAL_TRIP_DATA.bookings}
          documents={INITIAL_TRIP_DATA.documents}
          onClose={jest.fn()}
          onUpdateBookings={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).toContain('Bookings');
      expect(str).toContain('Train tickets');
      expect(str).toContain('Hotel');
      expect(str).toContain('Cab from Jaipur station');
      expect(str).toContain('DOCUMENTS');
      expect(str).toContain('ID for everyone');
      expect(str).toContain('Visa');
      expect(str).toContain('Add a booking or reminder');
    });

    it('renders AddTripBookingModal with category chips and form inputs', async () => {
      const renderer = await renderWithProvider(
        <AddTripBookingModal
          visible={true}
          onClose={jest.fn()}
          onSave={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).toContain('Add booking');
      expect(str).toContain('Train');
      expect(str).toContain('Flight');
      expect(str).toContain('Hotel');
      expect(str).toContain('Document');
      expect(str).toContain('Not booked');
      expect(str).toContain('REMINDER DATES (OPTIONAL · PICK ONE OR MORE)');
    });

    it('title and details hints follow the chosen category', async () => {
      const { TextInput } = require('react-native');
      const renderer = await renderWithProvider(
        <AddTripBookingModal visible={true} onClose={jest.fn()} onSave={jest.fn()} />
      );
      const placeholders = () =>
        renderer.root.findAllByType(TextInput).map((n: any) => n.props.placeholder);
      expect(placeholders()).toContain('e.g., Kalka-Shimla train');

      const flightChip = renderer.root
        .findAll((n: any) => typeof n.props.onPress === 'function' && n.findAll((c: any) => c.type === Text && c.props.children === 'Flight').length > 0)
        .pop()!;
      await ReactTestRenderer.act(async () => flightChip.props.onPress());
      expect(placeholders()).toContain('e.g., Delhi to Goa flight');
      expect(placeholders()).not.toContain('e.g., Kalka-Shimla train');

      const hotelChip = renderer.root
        .findAll((n: any) => typeof n.props.onPress === 'function' && n.findAll((c: any) => c.type === Text && c.props.children === 'Hotel').length > 0)
        .pop()!;
      await ReactTestRenderer.act(async () => hotelChip.props.onPress());
      expect(placeholders()).toContain('e.g., Hotel stay in Shimla');
      expect(placeholders()).toContain('e.g., Dec 10–14 · 4 nights · 2 rooms');
    });
  });

  describe('TRP-04: booking reminders on several days (remindOns)', () => {
    const pressByLabel = (renderer: any, label: string) =>
      renderer.root
        .findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
        .pop()!;
    const chipByText = (renderer: any, text: string) =>
      renderer.root
        .findAll((n: any) => typeof n.props.onPress === 'function' && n.findAll((c: any) => c.type === Text && c.props.children === text).length > 0)
        .pop()!;

    it('saves several reminder days, sorted', async () => {
      const { TextInput } = require('react-native');
      const onSave = jest.fn();
      const renderer = await renderWithProvider(
        <AddTripBookingModal visible={true} onClose={jest.fn()} onSave={onSave} />
      );
      const titleInput = renderer.root.findAllByType(TextInput)[0];
      await ReactTestRenderer.act(async () => titleInput.props.onChangeText('Goa flight'));

      // Dates come from the calendar (several at once), not typed.
      const { AppCalendarDatePickerModal } = require('../src/components/AppCalendarDatePickerModal');
      await ReactTestRenderer.act(async () => pressByLabel(renderer, 'Choose reminder dates').props.onPress());
      await ReactTestRenderer.act(async () =>
        renderer.root.findByType(AppCalendarDatePickerModal).props.onConfirmMultiple(['2099-01-20'])
      );
      await ReactTestRenderer.act(async () => chipByText(renderer, 'Today').props.onPress());

      expect(extractRenderedText(renderer)).toContain('2 reminders set');
      await ReactTestRenderer.act(async () => pressByLabel(renderer, 'Save booking').props.onPress());

      const today = new Date();
      const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Goa flight', remindOns: [todayIso, '2099-01-20'] })
      );
    });

    it('edit shows the saved days, and "No reminder" clears them to []', async () => {
      const onSave = jest.fn();
      const renderer = await renderWithProvider(
        <AddTripBookingModal
          visible={true}
          onClose={jest.fn()}
          onSave={onSave}
          initialValues={{ id: 'b1', kind: 'TRAIN', title: 'Train', remindOns: ['2099-02-01', '2099-01-05'] }}
        />
      );
      expect(extractRenderedText(renderer)).toContain('2 reminders set');
      await ReactTestRenderer.act(async () => chipByText(renderer, 'No reminder').props.onPress());
      await ReactTestRenderer.act(async () => pressByLabel(renderer, 'Save booking').props.onPress());
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ remindOns: [] }));
    });

    it('maps remindOns from the API, and still reads an old single remindOn', () => {
      const { mapApiBookingToUi } = require('../src/screens/mainScreens/tasksScreen/components/tripPlanner/tripApiHelpers');
      const many = mapApiBookingToUi({ id: 'b', kind: 'TRAIN', title: 't', status: 'PENDING', remindOns: ['2026-11-25', '2026-11-20', '2026-11-28'] });
      expect(many.remindOns).toEqual(['2026-11-20', '2026-11-25', '2026-11-28']);
      expect(many.reminder).toMatch(/^Reminders .+ \+1$/);
      const old = mapApiBookingToUi({ id: 'b', kind: 'TRAIN', title: 't', status: 'PENDING', remindOn: '2026-11-25' });
      expect(old.remindOns).toEqual(['2026-11-25']);
    });
  });

  describe('TRP-05: TripPackingModal', () => {
    it('renders packing list with category pill and sections', async () => {
      const renderer = await renderWithProvider(
        <TripPackingModal
          visible={true}
          destination="Jaipur, Rajasthan"
          tripMembers={INITIAL_TRIP_DATA.members}
          packingItems={INITIAL_TRIP_DATA.packingItems}
          onClose={jest.fn()}
          onUpdatePackingItems={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).toContain('Packing · Jaipur trip');
      expect(str).toContain('Jaipur trip packing');
      expect(str).toContain('1 of 6 packed');
      expect(str).toContain('Everyone');
      expect(str).toContain('Shared');
      expect(str).toContain('Phone chargers');
      expect(str).toContain('First-aid kit');
      expect(str).toContain('Snacks for the train');
      expect(str).toContain('Tickets and IDs');
      expect(str).toContain('Warm jackets');
      expect(str).toContain('Aarav’s school books');
      expect(str).toContain('Add packing items');
    });
  });

  describe('TRP-05b: "Anyone can pick it up" items', () => {
    const items = [
      { id: 's1', title: 'Hot water bottles', category: 'shared', assignedTo: 'Shared', isPacked: false },
      { id: 'p1', title: 'Gloves', category: 'personal', assignedTo: 'Shivam', assignedInitial: 'S', assignedBg: '#233E67', isPacked: false },
      { id: 'p2', title: 'Warm clothes', category: 'personal', assignedTo: 'Priya', assignedInitial: 'P', assignedBg: '#233E67', isPacked: false },
    ] as any;

    it('shows an "everyone" badge on the row and lists it under every person', async () => {
      const renderer = await renderWithProvider(
        <TripPackingModal
          visible={true}
          destination="Kedarnath"
          tripMembers={[{ id: 'm1', name: 'Priya' }, { id: 'm2', name: 'Shivam' }] as any}
          packingItems={items}
          onClose={jest.fn()}
          onUpdatePackingItems={jest.fn()}
        />
      );
      const buttons = () => renderer.root.findAllByType(TouchableOpacity);
      const label = (b: any) => String(b.props.accessibilityLabel || '');
      expect(buttons().some((b) => label(b).startsWith('Hot water bottles: anyone can pick it up'))).toBe(true);

      const priya = buttons().find((b) => label(b) === 'Filter by Priya')!;
      await ReactTestRenderer.act(async () => priya.props.onPress());
      const str = extractRenderedText(renderer);
      expect(str).toContain('Hot water bottles'); // anyone's item shows for Priya
      expect(str).toContain('Warm clothes');
      expect(str).not.toContain('Gloves'); // Shivam's own item does not
    });
  });

  describe('TRP-06: TripsListModal & API mapper', () => {
    it('renders Upcoming / Past tabs in TripsListModal', async () => {
      const renderer = await renderWithProvider(
        <TripsListModal
          visible={true}
          onClose={jest.fn()}
          onSelectTrip={jest.fn()}
          onPlanNewTrip={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).toContain('Trips');
      expect(str).toContain('Upcoming');
      expect(str).toContain('Past');
    });

    it('maps backend TripDetailApiItem cleanly via mapApiTripToUiTrip', () => {
      const mapped = mapApiTripToUiTrip({
        id: 'd4ddf7e4-89c9-4203-a94a-36fd5924219e',
        name: 'Hill trip',
        destination: 'Shimla, Himachal Pradesh',
        startsOn: '2026-12-10',
        endsOn: '2026-12-14',
        days: 5,
        daysLeft: 14,
        addToCalendar: true,
        packingList: {
          id: '97924df9-8837-4a4e-9394-46f6c17ac381',
          name: 'Hill trip packing',
          totalItems: 3,
          packedItems: 1,
        },
        bookings: [
          {
            id: '14ad2ef4-675e-4152-87ba-99c018241e3a',
            kind: 'TRAIN',
            title: 'Kalka-Shimla train',
            details: 'Dec 10 - 3 seats',
            status: 'PENDING',
            remindOn: '2026-11-25',
          },
        ],
        goingMembers: [
          { memberId: 'm1', fullName: 'Priya', isYou: true },
        ],
      });

      expect(mapped.id).toBe('d4ddf7e4-89c9-4203-a94a-36fd5924219e');
      expect(mapped.packingListId).toBe('97924df9-8837-4a4e-9394-46f6c17ac381');
      expect(mapped.hasPackingList).toBe(true);
      expect(mapped.bookings).toHaveLength(1);
      expect(mapped.bookings[0].type).toBe('train');
      expect(mapped.step1Done).toBe(true);
      expect(mapped.step2Done).toBe(true);
      expect(mapped.packingTotalItems).toBe(3);
      expect(mapped.packingPackedItems).toBe(1);
    });

    it('derives packing counts from existingPackingItems when trip detail omits counts', () => {
      const mapped = mapApiTripToUiTrip(
        {
          id: 'd4ddf7e4-89c9-4203-a94a-36fd5924219e',
          name: 'Jaipur trip',
          destination: 'Jaipur',
          startsOn: '2026-11-29',
          endsOn: '2026-12-03',
          days: 5,
          daysLeft: 3,
          addToCalendar: true,
          packingList: {
            id: '97924df9-8837-4a4e-9394-46f6c17ac381',
            name: 'Jaipur trip packing',
          },
          bookings: [],
          goingMembers: [{ memberId: 'm1', fullName: 'Rupesh', isYou: true }],
        },
        [],
        [
          {
            id: 'i1',
            title: 'Dry fruits',
            category: 'shared',
            assignedTo: 'Shared',
            assignedInitial: '',
            assignedBg: '#fff',
            isPacked: true,
          },
          {
            id: 'i2',
            title: 'Toran',
            category: 'shared',
            assignedTo: 'Shared',
            assignedInitial: '',
            assignedBg: '#fff',
            isPacked: true,
          },
        ]
      );

      expect(mapped.packingTotalItems).toBe(2);
      expect(mapped.packingPackedItems).toBe(2);
    });

    it('falls back cleanly in TripsListModal when summary booking counts are missing instead of showing undefined/undefined', async () => {
      const { store } = require('../src/redux/store');
      store.dispatch({
        type: 'trips/fetchTrips/fulfilled',
        payload: {
          success: true,
          tab: 'UPCOMING',
          counts: { upcoming: 1, past: 0 },
          trips: [
            {
              id: 't1',
              name: 'Jaipur trip',
              destination: 'Jaipur',
              startsOn: '2026-11-29',
              endsOn: '2026-12-03',
              days: 5,
              daysLeft: 3,
              isCurrent: false,
              addToCalendar: true,
              hasPackingList: true,
              packingListId: 'p1',
              goingCount: 4,
              goingMembers: [],
            },
          ],
        },
      });

      const renderer = await renderWithProvider(
        <TripsListModal
          visible={true}
          onClose={jest.fn()}
          onSelectTrip={jest.fn()}
          onPlanNewTrip={jest.fn()}
        />
      );

      const str = extractRenderedText(renderer);
      expect(str).not.toContain('undefined');
      expect(str).toContain('Packing ready');
    });
  });
});
