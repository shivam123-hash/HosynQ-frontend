import React from 'react';
import { TextInput } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MobileNumberScreen from '../src/screens/authScreens/mobileNumberScreens/MobileNumberScreen';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
}));

jest.mock('../src/redux', () => ({
  useAppDispatch: () => jest.fn(),
  useAppSelector: (selector: any) =>
    selector({ auth: { loading: false, error: null } }),
}));

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  ReactTestRenderer.act(() => renderer?.unmount());
  renderer = undefined;
  jest.useRealTimers();
});

const renderScreen = () => {
  ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <MobileNumberScreen />
      </SafeAreaProvider>,
    );
  });
  return () => renderer!.root.findByType(TextInput);
};

describe('MobileNumberScreen mobile number input', () => {
  test('starts empty so the placeholder is visible', () => {
    const getInput = renderScreen();
    expect(getInput().props.value).toBe('');
    expect(getInput().props.placeholder).toBe('+91  0000000000');
  });

  test('adds +91 once a digit is typed and clears back to the placeholder', () => {
    const getInput = renderScreen();

    ReactTestRenderer.act(() => getInput().props.onChangeText('9'));
    expect(getInput().props.value).toBe('+91 9');

    ReactTestRenderer.act(() => getInput().props.onChangeText('+91 98765'));
    expect(getInput().props.value).toBe('+91 98765');

    // Backspacing every digit leaves "+91 ", which should reset to empty.
    ReactTestRenderer.act(() => getInput().props.onChangeText('+91 '));
    expect(getInput().props.value).toBe('');
  });
});
