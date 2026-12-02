import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/redux/store';
import {
  fetchHomePageThunk,
  resetHomeFeed,
} from '../src/redux/features/home/homeSlice';
import HomeScreen from '../src/screens/mainScreens/homeScreen/HomeScreen';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const getAllTexts = (renderer: ReactTestRenderer.ReactTestRenderer): string =>
  renderer.root
    .findAllByType(Text)
    .map((n) => {
      const ch = n.props.children;
      if (Array.isArray(ch)) return ch.join('');
      return ch !== undefined && ch !== null ? String(ch) : '';
    })
    .join(' | ');

describe('HomeScreen · Dynamic Life Profile Card (PROFILE_CARD)', () => {
  let activeRenderer: ReactTestRenderer.ReactTestRenderer | null = null;

  const renderHome = async (onContinueProfile?: jest.Mock) => {
    await ReactTestRenderer.act(async () => {
      activeRenderer = ReactTestRenderer.create(
        <Provider store={store}>
          <SafeAreaProvider initialMetrics={initialMetrics}>
            <HomeScreen onContinueProfile={onContinueProfile} />
          </SafeAreaProvider>
        </Provider>
      );
    });
    return activeRenderer!;
  };

  afterEach(async () => {
    if (activeRenderer) {
      await ReactTestRenderer.act(async () => {
        activeRenderer?.unmount();
      });
      activeRenderer = null;
    }
    store.dispatch(resetHomeFeed());
  });

  it('shows Life Profile card with 0% and Start CTA when Home API returns PROFILE_CARD', async () => {
    store.dispatch(
      fetchHomePageThunk.fulfilled(
        {
          success: true,
          today: '2026-12-02',
          sections: [
            {
              type: 'PROFILE_CARD',
              data: {
                memberId: 'mem-shiva-1',
                completionPercentage: 0,
                nextRecommendedStep: 'personal',
              },
            },
          ],
          pagination: { limit: 7, hasMore: false, nextCursor: null },
        },
        'req-home-1',
        { query: {} }
      )
    );

    const onContinue = jest.fn();
    const renderer = await renderHome(onContinue);
    const texts = getAllTexts(renderer);

    expect(texts).toContain('LIFE PROFILE');
    expect(texts).toContain('0%');
    expect(texts).toContain('Complete your profile');
    expect(texts).toContain('0 of 5 sections done');
    expect(texts).toContain('Start');

    const cardBtn = renderer.root
      .findAllByType(TouchableOpacity)
      .find(
        (b) => b.props.accessibilityLabel === 'Life Profile 0% complete, Start'
      );
    expect(cardBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      cardBtn?.props.onPress();
    });
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('shows Continue CTA and dynamic percentage when profile is partially done (60%)', async () => {
    store.dispatch(
      fetchHomePageThunk.fulfilled(
        {
          success: true,
          today: '2026-12-02',
          sections: [
            {
              type: 'PROFILE_CARD',
              data: {
                memberId: 'mem-shiva-1',
                completionPercentage: 60,
                nextRecommendedStep: 'vaccination',
              },
            },
          ],
          pagination: { limit: 7, hasMore: false, nextCursor: null },
        },
        'req-home-2',
        { query: {} }
      )
    );

    const renderer = await renderHome();
    const texts = getAllTexts(renderer);

    expect(texts).toContain('60%');
    expect(texts).toContain('3 of 5 sections done');
    expect(texts).toContain('Continue');
  });

  it('hides Life Profile card completely when profile is 100% done (omitted by Home API or 100%)', async () => {
    store.dispatch(
      fetchHomePageThunk.fulfilled(
        {
          success: true,
          today: '2026-12-02',
          sections: [
            {
              type: 'PROFILE_CARD',
              data: {
                memberId: 'mem-shiva-1',
                completionPercentage: 100,
                nextRecommendedStep: null,
              },
            },
          ],
          pagination: { limit: 7, hasMore: false, nextCursor: null },
        },
        'req-home-3',
        { query: {} }
      )
    );

    const renderer = await renderHome();
    const texts = getAllTexts(renderer);
    expect(texts).not.toContain('Complete your profile');

    // Also test when Home API omits PROFILE_CARD altogether
    await ReactTestRenderer.act(async () => {
      store.dispatch(
        fetchHomePageThunk.fulfilled(
          {
            success: true,
            today: '2026-12-02',
            sections: [],
            pagination: { limit: 7, hasMore: false, nextCursor: null },
          },
          'req-home-4',
          { query: {} }
        )
      );
    });
    expect(getAllTexts(renderer)).not.toContain('Complete your profile');
  });
});
