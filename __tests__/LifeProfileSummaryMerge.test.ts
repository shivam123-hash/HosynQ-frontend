import { configureStore } from '@reduxjs/toolkit';
import lifeProfileReducer, {
  fetchLifeProfileSectionThunk,
  fetchLifeProfileSummaryThunk,
} from '../src/redux/features/lifeProfile/lifeProfileSlice';

const makeStore = () => configureStore({ reducer: { lifeProfile: lifeProfileReducer } });

const summary = (memberId: string, percent: number) => ({
  success: true,
  member: { memberId, fullName: 'Priya' },
  progress: { completionPercentage: percent, completedStepsCount: 2, totalSteps: 5 },
  privacy: { visibility: { personal: 'EVERYONE', health: 'ONLY_ME' } },
  consent: { healthAndId: true, canGive: true },
});

const sectionResponse = (memberId: string, section: string, data: any) => ({
  ...summary(memberId, 40),
  data: { [section]: data },
});

describe('life profile: summary + sections instead of view=full', () => {
  it('a summary fills progress / privacy / member without dropping loaded sections', () => {
    const store = makeStore();
    store.dispatch({
      type: fetchLifeProfileSectionThunk.fulfilled.type,
      payload: { section: 'personal', data: sectionResponse('m1', 'personal', { bloodGroup: 'O+' }) },
      meta: { arg: { memberId: 'm1', section: 'personal' } },
    });
    store.dispatch({
      type: fetchLifeProfileSummaryThunk.fulfilled.type,
      payload: summary('m1', 60),
      meta: { arg: { memberId: 'm1' } },
    });

    const full = store.getState().lifeProfile.full;
    expect(full.progress.completionPercentage).toBe(60);
    expect(full.privacy.visibility.personal).toBe('EVERYONE');
    expect(full.data.personal).toEqual({ bloodGroup: 'O+' });
    expect(store.getState().lifeProfile.consent).toEqual({ healthAndId: true, canGive: true });
  });

  it('each section read fills its own slot; vaccination tabs add to each other', () => {
    const store = makeStore();
    const dispatchSection = (section: string, data: any, tab?: string) =>
      store.dispatch({
        type: fetchLifeProfileSectionThunk.fulfilled.type,
        payload: { section, data: sectionResponse('m1', section, data), tab },
        meta: { arg: { memberId: 'm1', section, tab } },
      });

    dispatchSection('health', { primaryDoctor: 'Dr. Rao' });
    dispatchSection('vaccination', { vaccines: [{ id: 'v1' }] });
    dispatchSection('vaccination', { growth: [{ id: 'g1' }] }, 'growth');

    const data = store.getState().lifeProfile.full.data;
    expect(data.health).toEqual({ primaryDoctor: 'Dr. Rao' });
    expect(data.vaccination).toEqual({ vaccines: [{ id: 'v1' }], growth: [{ id: 'g1' }] });
  });

  it('another member starts afresh, so two members never mix', () => {
    const store = makeStore();
    store.dispatch({
      type: fetchLifeProfileSectionThunk.fulfilled.type,
      payload: { section: 'health', data: sectionResponse('m1', 'health', { primaryDoctor: 'Dr. Rao' }) },
      meta: { arg: { memberId: 'm1', section: 'health' } },
    });
    store.dispatch({
      type: fetchLifeProfileSummaryThunk.fulfilled.type,
      payload: summary('child-1', 20),
      meta: { arg: { memberId: 'child-1' } },
    });

    const full = store.getState().lifeProfile.full;
    expect(full.member.memberId).toBe('child-1');
    expect(full.data.health).toBeUndefined();
  });
});
