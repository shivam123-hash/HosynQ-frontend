import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import SearchScreen from '../src/screens/mainScreens/searchScreen/SearchScreen';

const mockMetrics = {
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
  frame: { x: 0, y: 0, width: 375, height: 812 },
};

describe('SearchScreen', () => {
  it('renders correctly with initial state', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={mockMetrics}>
          <SearchScreen />
        </SafeAreaProvider>
      );
    });

    expect(renderer!.root).toBeTruthy();
  });
});
