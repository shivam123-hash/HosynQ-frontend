import React from 'react';
import TestRenderer from 'react-test-renderer';
import CircleThreeDotsLoader from '../src/components/CircleThreeDotsLoader';

describe('CircleThreeDotsLoader', () => {
  it('renders default circular loader without crashing', () => {
    let tree: TestRenderer.ReactTestRenderer;
    TestRenderer.act(() => {
      tree = TestRenderer.create(<CircleThreeDotsLoader />);
    });
    expect(tree!.toJSON()).toBeDefined();
  });

  it('renders with custom size, dotSize and color', () => {
    let tree: TestRenderer.ReactTestRenderer;
    TestRenderer.act(() => {
      tree = TestRenderer.create(
        <CircleThreeDotsLoader size={36} dotSize={6} color="#4CC38A" duration={800} />
      );
    });
    expect(tree!.toJSON()).toBeDefined();
  });
});
