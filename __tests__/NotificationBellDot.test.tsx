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

  const render = (el: React.ReactElement) => {
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(el);
    });
    return tree!;
  };
  const badgeText = (tree: renderer.ReactTestRenderer) => {
    const badge = tree.root.findAll((n) => n.props.testID === 'notification-count-badge');
    if (!badge.length) return null;
    return badge[0].findAll((n) => typeof n.props.children === 'string')[0]?.props.children ?? null;
  };
  const bell = (tree: renderer.ReactTestRenderer) =>
    tree.root.findAll((n) => n.props.accessibilityRole === 'button' && /^Notifications/.test(n.props.accessibilityLabel || ''))[0];

  it('the bell shows the unread number instead of a dot', () => {
    const tree = render(<AppTopBar hasUnreadNotifications unreadCount={3} />);
    expect(badgeText(tree)).toBe('3');
    expect(bell(tree).props.accessibilityLabel).toBe('Notifications, 3 unread');
  });

  it('shows 99+ above 99', () => {
    expect(badgeText(render(<AppTopBar hasUnreadNotifications unreadCount={140} />))).toBe('99+');
  });

  it('shows nothing when everything is read', () => {
    const tree = render(<AppTopBar hasUnreadNotifications={false} unreadCount={0} />);
    expect(badgeText(tree)).toBeNull();
    expect(bell(tree).props.accessibilityLabel).toBe('Notifications');
    const dots = tree.root.findAll(
      (n) => typeof n.type === 'string' && JSON.stringify(n.props.style || '').includes('"borderRadius":4'),
    );
    expect(dots).toHaveLength(0);
  });

  it('falls back to the dot when a screen gives no count', () => {
    const none = render(<AppTopBar />);
    const some = render(<AppTopBar hasUnreadNotifications />);
    const dots = (t: renderer.ReactTestRenderer) =>
      t.root.findAll((n) => typeof n.type === 'string' && JSON.stringify(n.props.style || '').includes('"borderRadius":4')).length;
    expect(dots(some)).toBeGreaterThan(dots(none));
    expect(badgeText(some)).toBeNull();
  });
});
