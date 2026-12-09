import React from 'react';
import renderer, { act } from 'react-test-renderer';
import notificationsReducer from '../src/redux/features/notifications/notificationsSlice';
import { fetchHomePageThunk, fetchHomeSectionThunk } from '../src/redux/features/home/homeSlice';
import AppTopBar from '../src/components/AppTopBar';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const init = () => notificationsReducer(undefined, { type: '@@init' });

describe('unread notifications for every tab', () => {
  it("takes the count from Home's HEADER section", () => {
    const state = notificationsReducer(init(), {
      type: fetchHomePageThunk.fulfilled.type,
      payload: {
        today: '2026-12-09',
        sections: [{ type: 'HEADER', data: { unreadNotifications: 3 } }],
        pagination: { limit: 6, hasMore: false, nextCursor: null },
      },
      meta: { arg: { query: {} } },
    });
    expect(state.unreadCount).toBe(3);

    const after = notificationsReducer(state, {
      type: fetchHomeSectionThunk.fulfilled.type,
      payload: { section: 'HEADER', data: { unreadNotifications: 0 } },
      meta: { arg: { section: 'HEADER' } },
    });
    expect(after.unreadCount).toBe(0);
  });

  it('leaves the count alone for pages without a HEADER', () => {
    const start = { ...init(), unreadCount: 2 };
    const state = notificationsReducer(start, {
      type: fetchHomePageThunk.fulfilled.type,
      payload: { today: '', sections: [{ type: 'RECENTLY_DONE', data: {} }], pagination: {} },
      meta: { arg: { query: {}, isLoadMore: true } },
    });
    expect(state.unreadCount).toBe(2);
  });

  it('the bell shows no dot unless told there are unread notifications', () => {
    const dots = (el: React.ReactElement) => {
      let tree: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(el);
      });
      return tree!.root.findAll(
        (n) =>
          typeof n.type === 'string' &&
          JSON.stringify(n.props.style || '').includes('"borderRadius":4'),
      ).length;
    };
    const none = dots(<AppTopBar />);
    const some = dots(<AppTopBar hasUnreadNotifications unreadCount={2} />);
    expect(some).toBeGreaterThan(none);
  });
});
