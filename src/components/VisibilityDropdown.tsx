import React from 'react';
import { StyleProp, TextStyle, ViewStyle } from 'react-native';
import CommonDropdown from './CommonDropdown';

/**
 * "Who in the family can see this" for Complete profile sections and documents.
 * Values match the backend (LPS-19): sent as `visibility` inside each section of
 * PATCH /family/members/:id/life-profile, and on each item of `documents`.
 */
export type Visibility = 'ONLY_ME' | 'ADULTS' | 'EVERYONE';

/** Sections whose setting lives in the life profile's `privacy.visibility`. */
export type VisibilitySection = 'personal' | 'health' | 'vaccination';

export const VISIBILITY_OPTIONS: { label: string; value: Visibility; description: string }[] = [
  { label: 'Only me', value: 'ONLY_ME', description: 'Only you can see these details.' },
  { label: 'Adults', value: 'ADULTS', description: 'Adults in your family can see these details. Children can’t.' },
  { label: 'Everyone', value: 'EVERYONE', description: 'Everyone in your family can see these details.' },
];

/** The backend's own defaults, used until a setting has been saved. Documents default to ONLY_ME. */
export const DEFAULT_SECTION_VISIBILITY: Record<VisibilitySection, Visibility> = {
  personal: 'EVERYONE',
  health: 'ONLY_ME',
  vaccination: 'ONLY_ME',
};
export const DEFAULT_DOCUMENT_VISIBILITY: Visibility = 'ONLY_ME';

export const isVisibility = (value: unknown): value is Visibility =>
  value === 'ONLY_ME' || value === 'ADULTS' || value === 'EVERYONE';

/**
 * A section's saved setting from a life-profile response (every read, e.g. ?view=summary, returns
 * `privacy.visibility`), else the backend default.
 */
export const getSectionVisibility = (
  lifeProfile: any,
  section: VisibilitySection,
): Visibility => {
  const saved = lifeProfile?.privacy?.visibility?.[section];
  return isVisibility(saved) ? saved : DEFAULT_SECTION_VISIBILITY[section];
};

/** A document's saved setting, else the backend default (ONLY_ME). */
export const getDocumentVisibility = (document: any): Visibility =>
  isVisibility(document?.visibility) ? document.visibility : DEFAULT_DOCUMENT_VISIBILITY;

export interface VisibilityDropdownProps {
  value: Visibility;
  onChange: (value: Visibility) => void;
  disabled?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  /**
   * Shown like the form's own fields (label above, 50pt box). Pass the screen's
   * field and label styles where its colours differ (Health, Vaccination).
   */
  boxStyle?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
}

export const VisibilityDropdown: React.FC<VisibilityDropdownProps> = ({
  value,
  onChange,
  disabled,
  containerStyle,
  boxStyle,
  labelStyle,
}) => {
  const selected = VISIBILITY_OPTIONS.find((o) => o.value === value);
  return (
    <CommonDropdown
      label="Visibility"
      value={value}
      options={VISIBILITY_OPTIONS.map(({ label, value: v }) => ({ label, value: v }))}
      onSelect={(next) => {
        if (isVisibility(next)) onChange(next);
      }}
      helperText={selected?.description ?? 'Who in your family can see these details.'}
      disabled={disabled}
      containerStyle={containerStyle}
      variant="boxed"
      dropdownStyle={boxStyle}
      labelStyle={labelStyle}
    />
  );
};

export default VisibilityDropdown;
