import { BookingKind } from '../../../../../services/tripServices';
import { UiBookingType } from './types';

/** Title / details hints that match the chosen booking category. */
export const BOOKING_PLACEHOLDERS: Record<BookingKind, { title: string; details: string }> = {
  TRAIN: { title: 'e.g., Kalka-Shimla train', details: 'e.g., Dec 10 · 3 seats, 3A' },
  FLIGHT: { title: 'e.g., Delhi to Goa flight', details: 'e.g., Dec 10 · 6E 2134 · 4 passengers' },
  BUS: { title: 'e.g., Chandigarh-Manali Volvo bus', details: 'e.g., Dec 10 · 10 PM · 4 seats' },
  CAB: { title: 'e.g., Airport to hotel cab', details: 'e.g., Dec 10 · 6 AM pickup · SUV' },
  HOTEL: { title: 'e.g., Hotel stay in Shimla', details: 'e.g., Dec 10–14 · 4 nights · 2 rooms' },
  DOCUMENT: { title: 'e.g., Passport, Visa or ID copies', details: 'e.g., For everyone · carry printouts' },
  OTHER: { title: 'e.g., Sightseeing tickets', details: 'e.g., Dec 12 · 4 tickets' },
};

export const BOOKING_KIND_OPTIONS: Array<{
  kind: BookingKind;
  uiType: UiBookingType;
  label: string;
}> = [
  { kind: 'TRAIN', uiType: 'train', label: 'Train' },
  { kind: 'FLIGHT', uiType: 'flight', label: 'Flight' },
  { kind: 'BUS', uiType: 'bus', label: 'Bus' },
  { kind: 'CAB', uiType: 'cab', label: 'Cab' },
  { kind: 'HOTEL', uiType: 'hotel', label: 'Hotel' },
  { kind: 'DOCUMENT', uiType: 'document', label: 'Document' },
  { kind: 'OTHER', uiType: 'other', label: 'Other' },
];
