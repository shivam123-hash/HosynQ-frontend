import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {
  VisibilityDropdown,
  getSectionVisibility,
  getDocumentVisibility,
} from '../src/components/VisibilityDropdown';
import CommonDropdown from '../src/components/CommonDropdown';
import { buildPersonalPayload } from '../src/screens/completeProfileScreens/innerScreens/personalInfoUtils';
import { DEFAULT_PERSONAL_INPUT_DATA } from '../src/screens/completeProfileScreens/innerScreens/personalInfoUtils';
import { buildHealthPayload } from '../src/screens/completeProfileScreens/innerScreens/healthPayloadUtils';
import { DEFAULT_HEALTH_FORM_VALUES } from '../src/screens/completeProfileScreens/innerScreens/HealthProfileInputScreen';

describe('VisibilityDropdown', () => {
  it('offers ONLY_ME, ADULTS and EVERYONE and reports the picked value', () => {
    const onChange = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <VisibilityDropdown value="ADULTS" onChange={onChange} />,
      );
    });
    const dropdown = renderer!.root.findByType(CommonDropdown);
    expect(dropdown.props.label).toBe('Visibility');
    expect(dropdown.props.options.map((o: any) => o.value)).toEqual([
      'ONLY_ME',
      'ADULTS',
      'EVERYONE',
    ]);
    ReactTestRenderer.act(() => {
      dropdown.props.onSelect('EVERYONE');
    });
    expect(onChange).toHaveBeenCalledWith('EVERYONE');
  });

  it('reads the saved section setting from privacy.visibility, else the backend default', () => {
    const profile = { privacy: { visibility: { personal: 'ONLY_ME', health: 'ADULTS' } } };
    expect(getSectionVisibility(profile, 'personal')).toBe('ONLY_ME');
    expect(getSectionVisibility(profile, 'health')).toBe('ADULTS');
    expect(getSectionVisibility(profile, 'vaccination')).toBe('ONLY_ME');
    expect(getSectionVisibility(undefined, 'personal')).toBe('EVERYONE');
  });

  it('defaults a document to ONLY_ME, like the backend', () => {
    expect(getDocumentVisibility({ visibility: 'ADULTS' })).toBe('ADULTS');
    expect(getDocumentVisibility({ visibility: 'FAMILY' })).toBe('ONLY_ME');
    expect(getDocumentVisibility(undefined)).toBe('ONLY_ME');
  });
});

describe('visibility in section payloads', () => {
  it('sends personal.visibility when chosen', () => {
    const payload = buildPersonalPayload({
      ...DEFAULT_PERSONAL_INPUT_DATA,
      fullName: 'Tester One',
      visibility: 'ADULTS',
    });
    expect(payload.personal.visibility).toBe('ADULTS');
  });

  it('leaves personal.visibility out when not chosen', () => {
    const payload = buildPersonalPayload({ ...DEFAULT_PERSONAL_INPUT_DATA, fullName: 'Tester One' });
    expect(payload.personal).not.toHaveProperty('visibility');
  });

  it('sends health.visibility when chosen', () => {
    const payload = buildHealthPayload({ ...DEFAULT_HEALTH_FORM_VALUES, visibility: 'EVERYONE' });
    expect(payload.visibility).toBe('EVERYONE');
  });
});
