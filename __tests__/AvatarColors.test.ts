import {
  AVATAR_COLOR_OPTIONS,
  avatarColorKeyOf,
  resolveAvatarColor,
  resolveAvatarColorOrUndefined,
} from '../src/units/avatarColors';
import { AVATAR_COLOR_OPTIONS as PICKER_OPTIONS } from '../src/screens/BasicProfileScreens/components';
import { getAvatarPaletteStyle } from '../src/screens/mainScreens/familyPulse/pulseApiHelpers';
import { resolveAvatarBgColor } from '../src/screens/mainScreens/menuScreens/profileHelpers';

const BACKEND_KEYS = ['amber', 'blue', 'rose', 'olive', 'green', 'purple', 'teal', 'brick'];

describe('avatar colours follow the base profile picker everywhere', () => {
  it('the picker and the helper share one palette covering every backend key', () => {
    expect(PICKER_OPTIONS).toBe(AVATAR_COLOR_OPTIONS);
    expect(AVATAR_COLOR_OPTIONS.map((o) => o.key)).toEqual(BACKEND_KEYS);
  });

  it('every backend key resolves to its picker shade, never the raw CSS word', () => {
    for (const { key, hex } of AVATAR_COLOR_OPTIONS) {
      expect(resolveAvatarColor(key)).toBe(hex);
      expect(resolveAvatarColor(key.toUpperCase())).toBe(hex);
      expect(resolveAvatarColor(key)).not.toBe(key);
    }
    expect(resolveAvatarColor('blue')).toBe('#233E67'); // not #0000FF
  });

  it('keeps hex values, falls back for empty or unknown', () => {
    expect(resolveAvatarColor('#123456')).toBe('#123456');
    expect(resolveAvatarColor('rgba(1,2,3,0.2)')).toBe('rgba(1,2,3,0.2)');
    expect(resolveAvatarColor(null)).toBe('#4E2F1D');
    expect(resolveAvatarColor('chartreuse', '#000000')).toBe('#000000');
    expect(resolveAvatarColorOrUndefined('chartreuse')).toBeUndefined();
    expect(resolveAvatarColorOrUndefined(undefined)).toBeUndefined();
  });

  it('pickers can find the key back from a hex', () => {
    expect(avatarColorKeyOf('#233E67')).toBe('blue');
    expect(avatarColorKeyOf('teal')).toBe('teal');
  });

  it('Pulse and profile helpers use the same shade for the same member', () => {
    expect(getAvatarPaletteStyle(0, 'blue').bgColor).toBe('#233E67');
    expect(getAvatarPaletteStyle(0, 'amber').bgColor).toBe('#4E2F1D');
    expect(resolveAvatarBgColor('blue')).toBe('#233E67');
    // unknown key → Pulse's own palette, not a broken colour
    expect(getAvatarPaletteStyle(0, 'nope').bgColor).toBe(getAvatarPaletteStyle(0).bgColor);
  });
});
