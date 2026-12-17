jest.mock('../src/services/apiClient', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(() => Promise.resolve({ data: { success: true, booking: { id: 'b1' } } })),
    patch: jest.fn(() => Promise.resolve({ data: { success: true, booking: { id: 'b1' } } })),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import apiClient from '../src/services/apiClient';
import tripServices, { buildBookingFormData } from '../src/services/tripServices';
import { AddTripBookingModal } from '../src/screens/mainScreens/tasksScreen/components/tripPlanner';
import { mapApiBookingToUi } from '../src/screens/mainScreens/tasksScreen/components/tripPlanner/tripApiHelpers';
import AppImagePickerBottomSheet from '../src/components/AppImagePickerBottomSheet';

const TRIP = '6fafc36b-3c22-44a3-9c61-c8b20dec24e0';
const BOOKING = 'cdc0815d-b8f7-4fd7-a44e-7090ebe15286';

/** Jest runs Node's FormData; record appends the way React Native's FormData keeps them. */
class RecordingFormData {
  _parts: Array<[string, any]> = [];
  append(key: string, value: any) {
    this._parts.push([key, value]);
  }
}
const realFormData = (globalThis as any).FormData;
beforeAll(() => {
  (globalThis as any).FormData = RecordingFormData;
});
afterAll(() => {
  (globalThis as any).FormData = realFormData;
});

/** [key, value] pairs of the form. */
const partsOf = (form: any): Array<[string, any]> => form._parts;

const photo = { uri: 'file:///tmp/ticket.jpg', name: 'ticket.jpg', type: 'image/jpeg' };

describe('Booking form-data (POST / PATCH trips/:id/bookings)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('add: text fields, one remindOns per day, files under "files"', () => {
    const parts = partsOf(
      buildBookingFormData({
        kind: 'FLIGHT',
        title: 'Kalka flight',
        details: 'Dec 10 · 3 seats',
        status: 'PENDING',
        remindOns: ['2026-12-18', '2026-12-20'],
        files: [photo],
      })
    );
    expect(parts).toEqual([
      ['kind', 'FLIGHT'],
      ['title', 'Kalka flight'],
      ['details', 'Dec 10 · 3 seats'],
      ['status', 'PENDING'],
      ['remindOns', '2026-12-18'],
      ['remindOns', '2026-12-20'],
      ['files', expect.objectContaining({ uri: photo.uri, name: 'ticket.jpg', type: 'image/jpeg' })],
    ]);
  });

  it('update: removeFileIds repeated, and no reminders is sent as "[]"', () => {
    const parts = partsOf(
      buildBookingFormData({
        status: 'DONE',
        remindOns: [],
        removeFileIds: ['a5a03a9e-96a0-4b60-83ef-68e6b67c5aee', 'dbfede75-03fe-4c2d-ae8e-8c46a7ad54df'],
      })
    );
    expect(parts).toEqual([
      ['status', 'DONE'],
      ['remindOns', '[]'],
      ['removeFileIds', 'a5a03a9e-96a0-4b60-83ef-68e6b67c5aee'],
      ['removeFileIds', 'dbfede75-03fe-4c2d-ae8e-8c46a7ad54df'],
    ]);
  });

  it('leaves out fields that were not given (a status-only update)', () => {
    expect(partsOf(buildBookingFormData({ status: 'DONE' }))).toEqual([['status', 'DONE']]);
  });

  it('addBooking and updateBooking send multipart/form-data', async () => {
    await tripServices.addBooking(TRIP, { kind: 'HOTEL', title: 'Taj' });
    expect(apiClient.post).toHaveBeenCalledWith(
      `trips/${TRIP}/bookings`,
      expect.anything(),
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    await tripServices.updateBooking(TRIP, BOOKING, { status: 'DONE' });
    expect(apiClient.patch).toHaveBeenCalledWith(
      `trips/${TRIP}/bookings/${BOOKING}`,
      expect.anything(),
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
  });

  it('maps booking.files from the API onto the list item', () => {
    const files = [{ id: 'f1', fileName: 'a.png', fileFormat: 'png', fileUrl: 'https://cdn/a.png' }];
    expect(
      mapApiBookingToUi({ id: 'b', kind: 'FLIGHT', title: 't', status: 'PENDING', files } as any).files
    ).toEqual(files);
  });
});

describe('Add / edit booking form photos', () => {
  const initialMetrics = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  };
  const render = async (el: React.ReactElement) => {
    let r: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(<SafeAreaProvider initialMetrics={initialMetrics}>{el}</SafeAreaProvider>);
    });
    return r!;
  };
  const press = (r: ReactTestRenderer.ReactTestRenderer, label: string) =>
    ReactTestRenderer.act(async () => {
      await r.root
        .findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
        .pop()!
        .props.onPress();
    });

  it('new booking: a picked photo is sent in files', async () => {
    const onSave = jest.fn();
    const r = await render(<AddTripBookingModal visible onClose={jest.fn()} onSave={onSave} />);
    await ReactTestRenderer.act(async () =>
      r.root.findAllByType(TextInput)[0].props.onChangeText('Kalka flight')
    );
    await press(r, 'Add booking photo');
    await ReactTestRenderer.act(async () =>
      r.root
        .findByType(AppImagePickerBottomSheet)
        .props.onSelectImage({ path: photo.uri, mime: 'image/jpeg', fileName: 'ticket.jpg' })
    );
    await press(r, 'Save booking');
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Kalka flight', files: [photo], removeFileIds: [] })
    );
  });

  it('edit: shows attached photos; removing one sends its id in removeFileIds', async () => {
    const onSave = jest.fn();
    const r = await render(
      <AddTripBookingModal
        visible
        onClose={jest.fn()}
        onSave={onSave}
        initialValues={{
          id: BOOKING,
          kind: 'HOTEL',
          title: 'Taj Shimla',
          files: [
            { id: 'a5a03a9e-96a0-4b60-83ef-68e6b67c5aee', fileFormat: 'png', fileUrl: 'https://cdn/1.png' },
            { id: 'dbfede75-03fe-4c2d-ae8e-8c46a7ad54df', fileFormat: 'jpg', fileUrl: 'https://cdn/2.jpg' },
          ],
        }}
      />
    );
    await press(r, 'Remove attached photo 1');
    expect(
      r.root.findAll((n: any) => n.props.accessibilityLabel === 'Remove attached photo 1').length
    ).toBeGreaterThan(0); // the second photo moved up
    await press(r, 'Save booking');
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ removeFileIds: ['a5a03a9e-96a0-4b60-83ef-68e6b67c5aee'], files: [] })
    );
  });

  it('hides "Add photo" once 5 are attached', async () => {
    const files = Array.from({ length: 5 }, (_, i) => ({ id: `id-${i}`, fileFormat: 'png', fileUrl: `https://cdn/${i}.png` }));
    const r = await render(
      <AddTripBookingModal
        visible
        onClose={jest.fn()}
        onSave={jest.fn()}
        initialValues={{ id: BOOKING, kind: 'HOTEL', title: 'Taj', files }}
      />
    );
    expect(r.root.findAll((n: any) => n.props.accessibilityLabel === 'Add booking photo')).toHaveLength(0);
  });
});

describe('Reminder dates: calendar with several days', () => {
  const { AppCalendarDatePickerModal } = require('../src/components/AppCalendarDatePickerModal');
  const initialMetrics = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  };
  const render = async (el: React.ReactElement) => {
    let r: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(<SafeAreaProvider initialMetrics={initialMetrics}>{el}</SafeAreaProvider>);
    });
    return r!;
  };
  const tap = (r: ReactTestRenderer.ReactTestRenderer, label: string) =>
    ReactTestRenderer.act(async () => {
      r.root
        .findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
        .pop()!
        .props.onPress();
    });

  it('the booking form has no typed date box, only the calendar button', async () => {
    const r = await render(<AddTripBookingModal visible onClose={jest.fn()} onSave={jest.fn()} />);
    expect(
      r.root.findAll((n: any) => n.props.accessibilityLabel === 'Reminder date')
    ).toHaveLength(0);
    expect(
      r.root.findAll((n: any) => n.props.accessibilityLabel === 'Choose reminder dates').length
    ).toBeGreaterThan(0);
  });

  it('taps toggle several days; Done returns them sorted', async () => {
    const onConfirmMultiple = jest.fn();
    const r = await render(
      <AppCalendarDatePickerModal
        visible
        multiple
        title="Reminder dates"
        initialDate="2099-03-01"
        minimumDate={new Date(2099, 2, 1)}
        maximumDate={new Date(2099, 2, 31)}
        onConfirmMultiple={onConfirmMultiple}
        onClose={jest.fn()}
      />
    );
    await tap(r, '20 March 2099');
    await tap(r, '5 March 2099');
    await tap(r, '12 March 2099');
    await tap(r, '20 March 2099'); // second tap removes it
    await tap(r, 'Done');
    expect(onConfirmMultiple).toHaveBeenCalledWith(['2099-03-05', '2099-03-12']);
  });

  it('opens with the saved days ticked and stops at the limit', async () => {
    const onConfirmMultiple = jest.fn();
    const r = await render(
      <AppCalendarDatePickerModal
        visible
        multiple
        initialDates={['2099-03-10', '2099-03-02']}
        maxSelections={2}
        minimumDate={new Date(2099, 2, 1)}
        maximumDate={new Date(2099, 2, 31)}
        onConfirmMultiple={onConfirmMultiple}
        onClose={jest.fn()}
      />
    );
    const day = (label: string) =>
      r.root.findAll((n: any) => n.props.accessibilityLabel === label && n.props.accessibilityState).pop()!;
    expect(day('2 March 2099').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    await tap(r, '15 March 2099'); // a third day is over the limit
    await tap(r, 'Done');
    expect(onConfirmMultiple).toHaveBeenCalledWith(['2099-03-02', '2099-03-10']);
  });

  it('single-date mode (date of birth etc.) still works as before', async () => {
    const onConfirm = jest.fn();
    const r = await render(
      <AppCalendarDatePickerModal
        visible
        initialDate="2020-05-10"
        maximumDate={new Date(2020, 11, 31)}
        onConfirm={onConfirm}
        onClose={jest.fn()}
      />
    );
    await tap(r, '14 May 2020');
    await tap(r, 'Done');
    expect(onConfirm).toHaveBeenCalledWith(expect.any(Date), '14 May 2020', '2020-05-14');
  });
});
