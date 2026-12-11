import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Animated } from 'react-native';
import {
  AddMeasurementScreen,
  AddMilestoneScreen,
} from '../src/screens/completeProfileScreens';

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('AddMeasurementScreen', () => {
  beforeAll(() => {
    jest.spyOn(Animated, 'timing').mockImplementation(
      () =>
        ({
          start: (cb?: any) => cb && cb({ finished: true }),
          stop: () => {},
          reset: () => {},
        } as any),
    );
  });

  it('renders correctly with default measurement values and saves', async () => {
    const handleClose = jest.fn();
    const handleSave = jest.fn();

    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddMeasurementScreen
            childName="Aarav"
            initialData={{ height: 133.5, weight: 28.4 }}
            onClose={handleClose}
            onSave={handleSave}
          />
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(root.findByProps({ children: 'Add measurement' })).toBeTruthy();
    expect(root.findByProps({ children: 'Aarav · Growth' })).toBeTruthy();
    expect(root.findByProps({ children: 'Height' })).toBeTruthy();
    expect(root.findByProps({ children: 'Weight' })).toBeTruthy();
    expect(root.findByProps({ children: 'Remind me to measure' })).toBeTruthy();

    const saveButton = root.findByProps({
      title: 'Save measurement',
    });
    expect(saveButton).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      await saveButton.props.onPress();
    });

    expect(handleSave).toHaveBeenCalledWith(
      expect.objectContaining({
        height: 133.5,
        weight: 28.4,
        unit: 'metric',
      }),
    );
    // Saving leaves through onSave alone; also closing used to undo the navigation.
    expect(handleClose).not.toHaveBeenCalled();
  });

  it('lets the value be typed as well as stepped, in either unit', async () => {
    const handleSave = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddMeasurementScreen childName="Aarav" onSave={handleSave} />
        </SafeAreaProvider>,
      );
    });
    const root = renderer!.root;
    const heightInput = () => root.findByProps({ accessibilityLabel: 'Height in centimetres' });
    const weightInput = () => root.findByProps({ accessibilityLabel: 'Weight in kilograms' });

    ReactTestRenderer.act(() => {
      heightInput().props.onFocus();
      heightInput().props.onChangeText('180');
      heightInput().props.onBlur();
      weightInput().props.onFocus();
      weightInput().props.onChangeText('72.55abc');
    });
    expect(weightInput().props.value).toBe('72.5');
    ReactTestRenderer.act(() => weightInput().props.onBlur());
    expect(heightInput().props.value).toBe('180');

    // + still works after typing
    ReactTestRenderer.act(() => {
      root.findByProps({ accessibilityLabel: 'Increase height' }).props.onPress();
    });
    expect(heightInput().props.value).toBe('180.5');

    // Typed in pounds, saved in kilograms
    ReactTestRenderer.act(() => {
      const toggles = root.findAll(
        (n) =>
          typeof n.props.onPress === 'function' &&
          n.findAll((c) => c.props.children === 'ft · lb').length > 0,
      );
      toggles[toggles.length - 1].props.onPress();
    });
    const lbInput = root.findByProps({ accessibilityLabel: 'Weight in pounds' });
    ReactTestRenderer.act(() => {
      lbInput.props.onFocus();
      lbInput.props.onChangeText('220');
      lbInput.props.onBlur();
    });

    await ReactTestRenderer.act(async () => {
      await root.findByProps({ title: 'Save measurement' }).props.onPress();
    });
    expect(handleSave).toHaveBeenCalledWith(
      expect.objectContaining({ height: 180.5, weight: 99.8 }),
    );
  });
});

describe('AddMilestoneScreen', () => {
  it('renders correctly with default milestone values and saves', async () => {
    const handleClose = jest.fn();
    const handleSave = jest.fn();

    let renderer: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={safeAreaMetrics}>
          <AddMilestoneScreen
            childName="Aarav"
            initialData={{ title: 'Swam a full length of the pool' }}
            onClose={handleClose}
            onSave={handleSave}
          />
        </SafeAreaProvider>,
      );
    });

    const root = renderer!.root;
    expect(root.findByProps({ children: 'Add milestone' })).toBeTruthy();
    expect(root.findByProps({ children: 'Aarav · Milestones' })).toBeTruthy();
    expect(root.findByProps({ children: 'What happened?' })).toBeTruthy();
    expect(root.findByProps({ children: 'TYPE' })).toBeTruthy();
    expect(root.findByProps({ children: 'Physical' })).toBeTruthy();
    expect(root.findByProps({ children: 'Share in Family Pulse' })).toBeTruthy();

    const saveButton = root.findByProps({
      title: 'Save milestone',
    });
    expect(saveButton).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      await saveButton.props.onPress();
    });

    expect(handleSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Swam a full length of the pool',
        type: 'Physical',
        shareInPulse: true,
      }),
    );
    expect(handleClose).not.toHaveBeenCalled(); // onSave alone navigates back
  });
});
