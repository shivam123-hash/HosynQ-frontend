import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { useAfterModalDismiss } from '../src/hooks/useAfterModalDismiss';

let api: ReturnType<typeof useAfterModalDismiss>;
const Probe = () => {
  api = useAfterModalDismiss();
  return null;
};

describe('useAfterModalDismiss (photo sheet → gallery freeze fix)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    act(() => {
      ReactTestRenderer.create(<Probe />);
    });
  });
  afterEach(() => jest.useRealTimers());

  it('waits for the sheet to close, then opens the picker exactly once', () => {
    const openGallery = jest.fn();
    api.runAfterDismiss(openGallery);
    expect(openGallery).not.toHaveBeenCalled(); // not while the sheet is closing
    api.onDismiss();
    expect(openGallery).toHaveBeenCalledTimes(1);
    jest.runAllTimers();
    expect(openGallery).toHaveBeenCalledTimes(1); // the safety timer does not run it again
  });

  it('still opens if the close event never arrives', () => {
    const openCamera = jest.fn();
    api.runAfterDismiss(openCamera);
    jest.advanceTimersByTime(1000);
    expect(openCamera).toHaveBeenCalledTimes(1);
  });

  it('closing the sheet with Cancel opens nothing', () => {
    expect(() => api.onDismiss()).not.toThrow();
  });
});
