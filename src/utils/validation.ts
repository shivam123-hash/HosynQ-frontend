import { parseDateTimeString } from '../components/AppDateTimePicker';

/**
 * Reusable form validators.
 *
 * Every `validateX` returns an error message string when the value is invalid,
 * or `null` when it is valid, so screens can store the result straight into an
 * errors object and render it under the field:
 *
 *   const errors = {
 *     email: validateEmail(form.email),
 *     birthDate: validateMinAge(form.birthDate, { minAge: 18 }),
 *     phone: validatePhone(form.phone, { required: false }),
 *   };
 *   if (hasErrors(errors)) { ... }
 */

export type ValidationError = string | null;

export type ValidationErrors<K extends string = string> = Partial<
  Record<K, ValidationError>
>;

const isBlank = (value?: string | null): boolean => !value || !value.trim();

/** True if at least one field in the errors object has a message. */
export const hasErrors = (errors: ValidationErrors): boolean =>
  Object.values(errors).some(Boolean);

// ---------------------------------------------------------------------------
// Email
// ---------------------------------------------------------------------------

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export const isValidEmail = (email?: string | null): boolean =>
  !isBlank(email) && EMAIL_REGEX.test(email!.trim());

export const validateEmail = (
  email?: string | null,
  { required = true, label = 'Email' }: { required?: boolean; label?: string } = {},
): ValidationError => {
  if (isBlank(email)) {
    return required ? `${label} is required` : null;
  }
  return isValidEmail(email) ? null : 'Enter a valid email address';
};

// ---------------------------------------------------------------------------
// Phone number
// ---------------------------------------------------------------------------

export const PHONE_MAX_DIGITS = 10;

/** Keeps only digits and cuts to `maxDigits`. Use it in onChangeText. */
export const sanitizePhoneInput = (
  value: string,
  maxDigits: number = PHONE_MAX_DIGITS,
): string => value.replace(/\D/g, '').slice(0, maxDigits);

export const validatePhone = (
  phone?: string | null,
  {
    required = true,
    label = 'Phone number',
    minDigits = PHONE_MAX_DIGITS,
    maxDigits = PHONE_MAX_DIGITS,
  }: { required?: boolean; label?: string; minDigits?: number; maxDigits?: number } = {},
): ValidationError => {
  if (isBlank(phone)) {
    return required ? `${label} is required` : null;
  }
  const digits = phone!.replace(/\D/g, '');
  if (digits.length !== phone!.replace(/[\s-]/g, '').length) {
    return `${label} can only contain digits`;
  }
  if (digits.length > maxDigits) {
    return `${label} can't be more than ${maxDigits} digits`;
  }
  if (digits.length < minDigits) {
    return minDigits === maxDigits
      ? `${label} must be ${maxDigits} digits`
      : `${label} must be at least ${minDigits} digits`;
  }
  return null;
};

// ---------------------------------------------------------------------------
// Indian mobile number (login / sign-up)
// ---------------------------------------------------------------------------

export const INDIA_COUNTRY_CODE = '+91';

/** Indian mobile numbers are 10 digits and start with 6, 7, 8 or 9. */
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/** Digits typed after the country code: "+91 98765 43210" -> "9876543210". */
export const stripIndiaCountryCode = (value?: string | null): string => {
  const text = (value ?? '').trim();
  const withoutPrefix = text.startsWith('+91')
    ? text.slice(3)
    : text.replace(/^\+?91(?=\D|\d{10}$)/, '');
  return withoutPrefix.replace(/\D/g, '');
};

/** "9876543210" -> "+919876543210", the format the backend expects. */
export const toIndianE164 = (digits: string): string =>
  `${INDIA_COUNTRY_CODE}${digits}`;

export const isValidIndianMobile = (digits?: string | null): boolean =>
  INDIAN_MOBILE_REGEX.test((digits ?? '').replace(/\D/g, ''));

/**
 * Validates a 10-digit Indian mobile number (digits only, no +91).
 * `partial: true` is for live validation while typing: a correct but
 * unfinished number gives no error yet, a wrong first digit does.
 */
export const validateIndianMobile = (
  digits?: string | null,
  {
    required = true,
    partial = false,
    label = 'Mobile number',
  }: { required?: boolean; partial?: boolean; label?: string } = {},
): ValidationError => {
  const clean = (digits ?? '').replace(/\D/g, '');
  if (!clean) {
    return required && !partial ? `${label} is required` : null;
  }
  if (!/^[6-9]/.test(clean)) {
    return `${label} must start with 6, 7, 8 or 9`;
  }
  if (partial && clean.length < PHONE_MAX_DIGITS) {
    return null;
  }
  return validatePhone(clean, { required, label });
};

// ---------------------------------------------------------------------------
// Date of birth / age
// ---------------------------------------------------------------------------

/** Accepts a Date or any string the app's date picker produces ("8 Aug 1988", ISO, ...). */
const toDate = (value?: Date | string | null): Date | null => {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }
  if (isBlank(value)) {
    return null;
  }
  return parseDateTimeString(value.trim(), 'date');
};

/** Full years between `birthDate` and `today`. */
export const getAgeInYears = (birthDate: Date, today: Date = new Date()): number => {
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
};

/** Adult age: someone this old or older is an adult (18+). */
export const ADULT_AGE = 18;

/** True when the birth date makes the person 18 or older today. Just a hint, never a limit. */
export const isAdultBirthDate = (birthDate?: Date | string | null, today: Date = new Date()): boolean => {
  const date = toDate(birthDate);
  return Boolean(date) && getAgeInYears(date as Date, today) >= ADULT_AGE;
};

/** Latest birth date that still makes someone `minAge` today. Pass it as a date picker's maximumDate. */
export const getMaxBirthDateForAge = (minAge: number, today: Date = new Date()): Date =>
  new Date(today.getFullYear() - minAge, today.getMonth(), today.getDate());

export const validateMinAge = (
  birthDate?: Date | string | null,
  {
    minAge = 18,
    required = true,
    label = 'Birth date',
  }: { minAge?: number; required?: boolean; label?: string } = {},
): ValidationError => {
  const date = toDate(birthDate);
  if (!date) {
    return required ? `${label} is required` : null;
  }
  if (date.getTime() > Date.now()) {
    return `${label} can't be in the future`;
  }
  return getAgeInYears(date) >= minAge ? null : `You must be at least ${minAge} years old`;
};
