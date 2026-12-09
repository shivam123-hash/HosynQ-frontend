import {
  getAgeInYears,
  getMaxBirthDateForAge,
  hasErrors,
  isValidIndianMobile,
  stripIndiaCountryCode,
  toIndianE164,
  validateIndianMobile,
  isValidEmail,
  sanitizePhoneInput,
  validateEmail,
  validateMinAge,
  validatePhone,
} from '../src/utils/validation';

describe('validation utils', () => {
  it('validates email format', () => {
    expect(isValidEmail('riya@gmail.com')).toBe(true);
    expect(isValidEmail(' riya.s+1@mail.co.in ')).toBe(true);
    expect(isValidEmail('riya@gmail')).toBe(false);
    expect(isValidEmail('riya gmail.com')).toBe(false);
    expect(validateEmail('')).toBe('Email is required');
    expect(validateEmail('', { required: false })).toBeNull();
    expect(validateEmail('abc@')).toBe('Enter a valid email address');
  });

  it('allows at most 10 phone digits', () => {
    expect(validatePhone('9876543210')).toBeNull();
    expect(validatePhone('98765 43210')).toBeNull();
    expect(validatePhone('98765432101')).toBe("Phone number can't be more than 10 digits");
    expect(validatePhone('98765')).toBe('Phone number must be 10 digits');
    expect(validatePhone('98765abc10')).toBe('Phone number can only contain digits');
    expect(validatePhone('', { required: false })).toBeNull();
    expect(sanitizePhoneInput('+91 98765-43210')).toBe('9198765432');
  });

  it('requires a minimum age of 18', () => {
    const today = new Date();
    const exactly18 = getMaxBirthDateForAge(18, today);
    const dayAfter = new Date(exactly18.getFullYear(), exactly18.getMonth(), exactly18.getDate() + 1);

    expect(getAgeInYears(exactly18, today)).toBe(18);
    expect(validateMinAge(exactly18)).toBeNull();
    expect(validateMinAge(dayAfter)).toBe('You must be at least 18 years old');
    expect(validateMinAge('8 Aug 1988')).toBeNull();
    expect(validateMinAge(`1 Jan ${today.getFullYear() - 10}`)).toBe('You must be at least 18 years old');
    expect(validateMinAge('')).toBe('Birth date is required');
    expect(validateMinAge(new Date(Date.now() + 86400000), { minAge: 0 })).toBe(
      "Birth date can't be in the future",
    );
  });

  it('hasErrors detects any message', () => {
    expect(hasErrors({ email: null, phone: null })).toBe(false);
    expect(hasErrors({ email: null, phone: 'bad' })).toBe(true);
  });

  it('validates Indian mobile numbers', () => {
    expect(isValidIndianMobile('9876543210')).toBe(true);
    expect(isValidIndianMobile('6123456789')).toBe(true);
    expect(isValidIndianMobile('5876543210')).toBe(false);
    expect(isValidIndianMobile('987654321')).toBe(false);

    expect(validateIndianMobile('9876543210')).toBeNull();
    expect(validateIndianMobile('')).toBe('Mobile number is required');
    expect(validateIndianMobile('12345')).toBe('Mobile number must start with 6, 7, 8 or 9');
    expect(validateIndianMobile('98765')).toBe('Mobile number must be 10 digits');

    // While typing: unfinished but correct so far is fine, a wrong first digit is not.
    expect(validateIndianMobile('', { partial: true })).toBeNull();
    expect(validateIndianMobile('98765', { partial: true })).toBeNull();
    expect(validateIndianMobile('0', { partial: true })).toBe(
      'Mobile number must start with 6, 7, 8 or 9',
    );
  });

  it('strips and adds the +91 country code', () => {
    expect(stripIndiaCountryCode('+91 98765 43210')).toBe('9876543210');
    expect(stripIndiaCountryCode('+91 ')).toBe('');
    expect(stripIndiaCountryCode('919876543210')).toBe('9876543210');
    expect(stripIndiaCountryCode('9123456789')).toBe('9123456789');
    expect(toIndianE164('9876543210')).toBe('+919876543210');
  });
});
