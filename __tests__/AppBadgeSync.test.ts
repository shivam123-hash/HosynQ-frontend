import { configureStore, createSlice } from '@reduxjs/toolkit';
import { startAppBadgeSync } from '../src/services/appBadge';

const makeStore = () => {
  const initialState = { unreadCount: 0 };
  const slice = createSlice({
    name: 'notifications',
    initialState,
    reducers: {
      setCount: (state, action) => {
        state.unreadCount = action.payload;
      },
      // Like the app's logout: the very same initial slice comes back.
      reset: () => initialState,
    },
  });
  const store = configureStore({ reducer: { notifications: slice.reducer } });
  return { store, actions: slice.actions };
};

describe('app icon badge', () => {
  it('leaves the badge alone until the unread count has loaded', () => {
    const { store } = makeStore();
    const setBadge = jest.fn();
    startAppBadgeSync(store, setBadge);
    expect(setBadge).not.toHaveBeenCalled();
  });

  it('follows the unread count shown in the app', () => {
    const { store, actions } = makeStore();
    const setBadge = jest.fn();
    startAppBadgeSync(store, setBadge);

    store.dispatch(actions.setCount(34));
    expect(setBadge).toHaveBeenLastCalledWith(34);

    store.dispatch(actions.setCount(33));
    expect(setBadge).toHaveBeenLastCalledWith(33);

    store.dispatch(actions.setCount(0));
    expect(setBadge).toHaveBeenLastCalledWith(0);
    expect(setBadge).toHaveBeenCalledTimes(3);
  });

  it('does not call again when the count is unchanged, and clears on logout', () => {
    const { store, actions } = makeStore();
    const setBadge = jest.fn();
    const stop = startAppBadgeSync(store, setBadge);
    store.dispatch(actions.setCount(10));
    store.dispatch(actions.setCount(10));
    expect(setBadge).toHaveBeenCalledTimes(1);

    store.dispatch(actions.reset());
    expect(setBadge).toHaveBeenLastCalledWith(0);
    stop();
  });
});
