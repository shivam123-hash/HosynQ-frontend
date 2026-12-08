import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { TypedUseSelectorHook, useDispatch, useSelector } from 'react-redux';
import authReducer from './features/mobileFlow/authSlice';
import emailAuthReducer from './features/emailFlow/authSlice';
import baseProfileReducer from './features/baseProfileSet/baseProfileSlice';
import familyReducer from './features/family/familySlice';
import lifeProfileReducer from './features/lifeProfile/lifeProfileSlice';
import medicineReducer from './features/medicine/medicineSlice';
import tasksReducer from './features/tasks/tasksSlice';
import listsReducer from './features/lists/listsSlice';
import calendarReducer from './features/calendar/calendarSlice';
import notificationsReducer from './features/notifications/notificationsSlice';
import tripsReducer from './features/trips/tripsSlice';
import pulseReducer from './features/pulse/pulseSlice';
import vaultReducer from './features/vault/vaultSlice';
import remindersReducer from './features/reminders/remindersSlice';
import needsAttentionReducer from './features/home/needsAttentionSlice';
import chatReducer from './features/chat/chatSlice';
import homeReducer from './features/home/homeSlice';
import briefReducer from './features/home/briefSlice';
import consentsReducer from './features/consents/consentsSlice';
import dataRequestsReducer from './features/dataRequests/dataRequestsSlice';
import { setStore } from './storeRegistry';
import { sessionCleared } from './sessionActions';

const appReducer = combineReducers({
  auth: authReducer,
  emailAuth: emailAuthReducer,
  baseProfile: baseProfileReducer,
  family: familyReducer,
  lifeProfile: lifeProfileReducer,
  medicine: medicineReducer,
  tasks: tasksReducer,
  lists: listsReducer,
  calendar: calendarReducer,
  notifications: notificationsReducer,
  trips: tripsReducer,
  pulse: pulseReducer,
  vault: vaultReducer,
  reminders: remindersReducer,
  needsAttention: needsAttentionReducer,
  chat: chatReducer,
  home: homeReducer,
  brief: briefReducer,
  consents: consentsReducer,
  dataRequests: dataRequestsReducer,
});

type AppReducerState = ReturnType<typeof appReducer>;

const rootReducer = (
  state: AppReducerState | undefined,
  action: Parameters<typeof appReducer>[1]
): AppReducerState =>
  appReducer(sessionCleared.match(action) ? undefined : state, action);

export const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false,
    }),
});

setStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = () => {
  try {
    return useDispatch<AppDispatch>();
  } catch {
    return store.dispatch;
  }
};

export const useAppSelector: TypedUseSelectorHook<RootState> = (selector: any) => {
  try {
    return useSelector(selector);
  } catch {
    return selector(store.getState());
  }
};

export default store;

