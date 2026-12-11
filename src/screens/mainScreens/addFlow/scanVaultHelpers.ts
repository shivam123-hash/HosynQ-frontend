/**
 * Turns what POST /documents/read says about a document into what the scan
 * screens show and what Save to Family Vault sends.
 */

/** The Vault's own categories, the ones its screens list items under. */
export const SCAN_VAULT_CATEGORIES = [
  { id: 'DOCUMENTS', label: 'Documents' },
  { id: 'INSURANCE', label: 'Insurance' },
  { id: 'WARRANTIES_BILLS', label: 'Bills & warranties' },
  { id: 'HOME_ASSETS', label: 'Home assets' },
] as const;

export type ScanVaultCategory = (typeof SCAN_VAULT_CATEGORIES)[number]['id'];

export const scanVaultCategoryLabel = (category: string): string =>
  SCAN_VAULT_CATEGORIES.find((c) => c.id === category)?.label ?? 'Documents';

/** The Vault category a document of this type belongs in, from document.type. */
export const vaultCategoryForDocType = (type?: string | null): ScanVaultCategory => {
  switch (String(type || '').toUpperCase()) {
    case 'INSURANCE':
      return 'INSURANCE';
    case 'BILL':
    case 'WARRANTY':
    case 'RECEIPT':
      return 'WARRANTIES_BILLS';
    default:
      return 'DOCUMENTS';
  }
};

const TYPE_LABELS: Record<string, string> = {
  BILL: 'Bill',
  WARRANTY: 'Warranty',
  RECEIPT: 'Receipt',
  INSURANCE: 'Insurance',
  DRIVING_LICENCE: 'Driving licence',
  PASSPORT: 'Passport',
  VISA: 'Visa',
  AADHAAR: 'Aadhaar',
  PAN: 'PAN card',
  APPOINTMENT: 'Appointment',
  EVENT_NOTICE: 'Event notice',
  NOTICE: 'Notice',
  CERTIFICATE: 'Certificate',
  AGREEMENT: 'Agreement',
  MEMBERSHIP: 'Membership',
  PRESCRIPTION: 'Prescription',
  LICENCE: 'Licence',
  REPORT: 'Report',
};

/** "Bill", "Driving licence"…; null for OTHER or a type the app does not know. */
export const docTypeLabel = (type?: string | null): string | null =>
  TYPE_LABELS[String(type || '').toUpperCase()] ?? null;

// ID numbers are never shown in full on a screen; a bill's consumer number is.
const ID_TYPES = new Set(['AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENCE', 'VISA']);

/** The document number as the scan screen shows it: the last 4 digits only for ID papers. */
export const displayDocNumber = (type?: string | null, num?: string | null): string | null => {
  const clean = String(num || '').trim();
  if (!clean) return null;
  if (!ID_TYPES.has(String(type || '').toUpperCase()) || clean.length <= 4) return clean;
  return `•••• ${clean.slice(-4)}`;
};

export interface ScanDocumentInfo {
  type?: string;
  number?: string;
  nameOnDocument?: string;
}

/**
 * The Vault item has no number or name fields, so both go in its notes, with the
 * read summary when the server sent one. Undefined when there is nothing to keep.
 */
export const buildScanVaultNotes = (
  info: ScanDocumentInfo | null | undefined,
  summary?: string | null,
): string | undefined => {
  const lines: string[] = [];
  const num = String(info?.number || '').trim();
  const name = String(info?.nameOnDocument || '').trim();
  if (num) lines.push(`Number: ${num}`);
  if (name) lines.push(`Name on document: ${name}`);
  const text = String(summary || '').trim();
  if (text) lines.push(text);
  // The Vault keeps at most 1000 characters of notes.
  return lines.length ? lines.join('\n').slice(0, 1000) : undefined;
};
