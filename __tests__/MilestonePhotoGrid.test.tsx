import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Image, Text } from 'react-native';
import { MilestonePhotoGrid } from '../src/screens/mainScreens/familyPulse/MilestonePhotoGrid';

const render = (photos: string[]) => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    tree = ReactTestRenderer.create(<MilestonePhotoGrid photos={photos} />);
  });
  return tree;
};
const uris = (tree: ReactTestRenderer.ReactTestRenderer) =>
  tree.root.findAllByType(Image).map((i) => i.props.source.uri);

describe('milestone card photos', () => {
  it('shows both photos of a two-photo milestone, not just the first', () => {
    expect(uris(render(['a.webp', 'b.webp']))).toEqual(['a.webp', 'b.webp']);
  });

  it('shows one photo alone and nothing for none', () => {
    expect(uris(render(['a.webp']))).toEqual(['a.webp']);
    expect(render([]).toJSON()).toBeNull();
  });

  const texts = (tree: ReactTestRenderer.ReactTestRenderer) =>
    tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

  it('shows all three of a three-photo milestone, with no +N', () => {
    const tree = render(['a', 'b', 'c']);
    expect(uris(tree)).toEqual(['a', 'b', 'c']);
    expect(texts(tree)).toEqual([]);
  });

  it('shows four photos as a 2×2 grid, all visible', () => {
    const tree = render(['a', 'b', 'c', 'd']);
    expect(uris(tree)).toEqual(['a', 'b', 'c', 'd']);
    expect(texts(tree)).toEqual([]);
  });

  it('five or six photos: four in the grid, the rest counted as +N', () => {
    expect(texts(render(['a', 'b', 'c', 'd', 'e']))).toEqual(['+1']);
    const six = render(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(uris(six)).toEqual(['a', 'b', 'c', 'd']);
    expect(texts(six)).toEqual(['+2']);
  });
});
