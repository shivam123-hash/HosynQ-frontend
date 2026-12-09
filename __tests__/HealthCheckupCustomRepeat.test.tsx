import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  buildHealthPayload,
  mapBackendToHealthForm,
  mapCheckupRepeat,
} from '../src/screens/completeProfileScreens/innerScreens/healthPayloadUtils';
import HealthProfileInputScreen, {
  DEFAULT_HEALTH_FORM_VALUES,
} from '../src/screens/completeProfileScreens/innerScreens/HealthProfileInputScreen';

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const withCheckups = (checkups: any) => ({
  ...DEFAULT_HEALTH_FORM_VALUES,
  checkups: { ...DEFAULT_HEALTH_FORM_VALUES.checkups, ...checkups },
});

const findPressable = (node: any) => {
  let curr = node;
  while (curr && typeof curr.props?.onPress !== 'function') curr = curr.parent;
  return curr;
};

describe('Health checkup repeat', () => {
  test('maps every dropdown option to the backend enum', () => {
    expect(mapCheckupRepeat('3 months')).toBe('EVERY_3_MONTHS');
    expect(mapCheckupRepeat('6 months')).toBe('EVERY_6_MONTHS');
    expect(mapCheckupRepeat('1 year')).toBe('YEARLY');
    expect(mapCheckupRepeat('2 years')).toBe('EVERY_2_YEARS');
    expect(mapCheckupRepeat('Once')).toBe('ONCE');
    expect(mapCheckupRepeat('Custom')).toBe('CUSTOM');
  });

  test('custom sends checkupCustomDays; other options do not', () => {
    const custom = buildHealthPayload(
      withCheckups({ repeatEvery: 'Custom', customDays: '10' }) as any,
    );
    expect(custom.checkupRepeat).toBe('CUSTOM');
    expect(custom.checkupCustomDays).toBe(10);

    const yearly = buildHealthPayload(
      withCheckups({ repeatEvery: '2 years', customDays: '10' }) as any,
    );
    expect(yearly.checkupRepeat).toBe('EVERY_2_YEARS');
    expect(yearly.checkupCustomDays).toBeUndefined();
  });

  test('restores Custom + days and 2 years / Once from the backend', () => {
    const custom = mapBackendToHealthForm({
      checkupRepeat: 'CUSTOM',
      checkupCustomDays: 10,
    });
    expect(custom.checkups.repeatEvery).toBe('Custom');
    expect(custom.checkups.customDays).toBe('10');

    expect(
      mapBackendToHealthForm({ checkupRepeat: 'EVERY_2_YEARS' }).checkups
        .repeatEvery,
    ).toBe('2 years');
    expect(
      mapBackendToHealthForm({ checkupRepeat: 'ONCE' }).checkups.repeatEvery,
    ).toBe('Once');
  });

  test('days input shows only for Custom and blocks save until filled', () => {
    jest.useFakeTimers();
    const onSave = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <HealthProfileInputScreen userName="Priya" onSave={onSave} />
        </SafeAreaProvider>,
      );
    });
    const root = renderer!.root;
    const daysInputs = () =>
      root.findAllByProps({ testID: 'custom-repeat-days-input' });

    expect(daysInputs()).toHaveLength(0);

    ReactTestRenderer.act(() => {
      findPressable(root.findByProps({ children: '1 year' })).props.onPress();
    });
    ReactTestRenderer.act(() => {
      findPressable(root.findByProps({ children: 'Custom' })).props.onPress();
      jest.runAllTimers();
    });
    expect(daysInputs().length).toBeGreaterThan(0);

    // Save without days → blocked with an error message
    ReactTestRenderer.act(() => {
      root.findByProps({ title: 'Save' }).props.onPress();
    });
    expect(onSave).not.toHaveBeenCalled();
    expect(
      root.findAllByProps({ children: 'Enter how many days between checkups' })
        .length,
    ).toBeGreaterThan(0);

    // Only digits are kept
    ReactTestRenderer.act(() => {
      daysInputs()[0].props.onChangeText('1a0');
    });
    ReactTestRenderer.act(() => {
      root.findByProps({ title: 'Save' }).props.onPress();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0];
    expect(saved.checkups.repeatEvery).toBe('Custom');
    expect(saved.checkups.customDays).toBe('10');
    expect(buildHealthPayload(saved).checkupCustomDays).toBe(10);
    jest.useRealTimers();
  });
});
