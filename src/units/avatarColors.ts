/**
 * Avatar colours: the single source of truth.
 *
 * The backend stores and returns only a colour *key* (`avatarColor`: amber, blue, rose,
 * olive, green, purple, teal, brick), never a hex. Never put that key straight into a
 * style: React Native reads "blue", "green", "olive", "teal", "purple" as CSS colours
 * (#0000FF etc.) and "amber", "rose", "brick" as nothing. Always go through
 * `resolveAvatarColor`.
 */

export interface AvatarColorOption {
  key: string;
  hex: string;
  name: string;
}

/** Same order and shades as the base profile colour picker. */
export const AVATAR_COLOR_OPTIONS: AvatarColorOption[] = [
  { key: 'amber', hex: '#4E2F1D', name: 'Amber' },
  { key: 'blue', hex: '#233E67', name: 'Blue' },
  { key: 'rose', hex: '#4E1E34', name: 'Rose' },
  { key: 'olive', hex: '#55441A', name: 'Olive' },
  { key: 'green', hex: '#1D4325', name: 'Green' },
  { key: 'purple', hex: '#392654', name: 'Purple' },
  { key: 'teal', hex: '#14443A', name: 'Teal' },
  { key: 'brick', hex: '#562B21', name: 'Brick' },
];

export const DEFAULT_AVATAR_COLOR = AVATAR_COLOR_OPTIONS[0].hex;

const HEX_BY_KEY: Record<string, string> = Object.fromEntries(
  AVATAR_COLOR_OPTIONS.map((o) => [o.key, o.hex])
);

const isColorValue = (v: string) => /^(#|rgb|hsl)/i.test(v);

/**
 * Backend avatar colour → a colour a style can use.
 * - a known key ("blue") → its picker shade
 * - a hex / rgb() value → unchanged (local colours, older data)
 * - empty or unknown → `fallback` (default: amber)
 */
export function resolveAvatarColor(value: string | null | undefined, fallback: string): string;
export function resolveAvatarColor(value: string | null | undefined): string;
export function resolveAvatarColor(
  value: string | null | undefined,
  fallback: string = DEFAULT_AVATAR_COLOR
): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return fallback;
  if (isColorValue(raw)) return raw;
  return HEX_BY_KEY[raw.toLowerCase()] || fallback;
}

/** Like resolveAvatarColor, but undefined when the backend gave no usable colour (keep your own fallback). */
export const resolveAvatarColorOrUndefined = (value: string | null | undefined): string | undefined => {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return undefined;
  if (isColorValue(raw)) return raw;
  return HEX_BY_KEY[raw.toLowerCase()];
};

/** The key of a colour, whether given as key or as its hex (for pickers). */
export const avatarColorKeyOf = (value: string | null | undefined): string | undefined => {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!raw) return undefined;
  if (HEX_BY_KEY[raw]) return raw;
  return AVATAR_COLOR_OPTIONS.find((o) => o.hex.toLowerCase() === raw)?.key;
};
