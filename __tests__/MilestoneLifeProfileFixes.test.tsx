import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/redux/store';
import { MilestoneDetailModal } from '../src/screens/mainScreens/familyPulse';
import pulseServices from '../src/services/pulseServices';
import lifeProfileServices from '../src/services/lifeProfileServices';
import LifeMilestoneDetailScreen from '../src/screens/completeProfileScreens/innerScreens/LifeMilestoneDetailScreen';
import VaccinationScreen from '../src/screens/completeProfileScreens/innerScreens/VaccinationScreen';
import { CompleteProfileStep4Screen } from '../src/screens/completeProfileScreens';
import { fetchLifeProfileSectionThunk } from '../src/redux';
import { TEST_MILESTONES } from '../src/__test_fixtures__/pulseFixtures';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const render = async (element: React.ReactElement) => {
  let r: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider initialMetrics={initialMetrics}>{element}</SafeAreaProvider>
      </Provider>,
    );
  });
  return r!;
};

const press = async (r: ReactTestRenderer.ReactTestRenderer, label: string) => {
  const btn = r.root
    .findAllByType(TouchableOpacity)
    .find((t) => t.props.accessibilityLabel === label);
  expect(btn).toBeTruthy();
  await ReactTestRenderer.act(async () => {
    await btn!.props.onPress();
  });
};

const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => String(t.props.children));

afterEach(() => jest.restoreAllMocks());

describe('Milestone detail → Life Profile', () => {
  const MEMBER = TEST_MILESTONES[0].memberId!;

  it('a milestone already in the Life Profile sends only the visibility (no top-level milestones, no copy)', async () => {
    const save = jest
      .spyOn(pulseServices, 'saveMilestoneInLifeProfile')
      .mockResolvedValue({ success: true } as any);
    jest.spyOn(pulseServices, 'getLifeProfileMilestones').mockResolvedValue({} as any);

    const r = await render(
      <MilestoneDetailModal
        visible
        milestone={{ ...TEST_MILESTONES[0], inLifeProfile: true }}
        onClose={jest.fn()}
      />,
    );
    await press(r, 'Save in Life Profile');

    expect(save).toHaveBeenCalledTimes(1);
    const [memberId, payload] = save.mock.calls[0];
    expect(memberId).toBe(MEMBER);
    expect(payload).toEqual({ vaccination: { visibility: expect.any(String) } });
    expect(payload).not.toHaveProperty('milestones');
  });

  it('a Pulse-only milestone is added inside vaccination.milestones, not posted to Pulse again', async () => {
    const save = jest
      .spyOn(pulseServices, 'saveMilestoneInLifeProfile')
      .mockResolvedValue({ success: true } as any);
    jest.spyOn(pulseServices, 'getLifeProfileMilestones').mockResolvedValue({} as any);

    const r = await render(
      <MilestoneDetailModal
        visible
        milestone={{ ...TEST_MILESTONES[0], inLifeProfile: false }}
        onClose={jest.fn()}
      />,
    );
    await press(r, 'Save in Life Profile');

    const payload: any = save.mock.calls[0][1];
    expect(payload).not.toHaveProperty('milestones');
    expect(payload.vaccination.milestones).toEqual([
      expect.objectContaining({
        title: TEST_MILESTONES[0].title,
        achievedOn: TEST_MILESTONES[0].achievedOn,
        type: 'PHYSICAL',
        sharedToPulse: false,
      }),
    ]);
  });
});

describe('Life Profile milestone detail screen', () => {
  const entry = {
    id: '40000000-0000-4000-8000-000000000001',
    title: 'Got grade',
    type: 'OTHER',
    achievedOn: '2026-12-15',
    sharedToPulse: true,
  };

  it('the milestones tab opens the detail with the tapped milestone', async () => {
    const onMilestonePress = jest.fn();
    // The tab reads the loaded vaccination section from the store.
    store.dispatch({
      type: fetchLifeProfileSectionThunk.fulfilled.type,
      payload: { section: 'vaccination', data: { vaccination: { milestones: [entry] } } },
      meta: { arg: { memberId: 'm1', section: 'vaccination', tab: 'milestones' } },
    });
    const r = await render(
      <VaccinationScreen memberId="m1" initialTab="milestones" onMilestonePress={onMilestonePress} />,
    );
    const row = r.root
      .findAllByType(TouchableOpacity)
      .find((t) => t.findAll((n) => n.props.children === 'Got grade').length > 0);
    expect(row).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      row!.props.onPress();
    });
    expect(onMilestonePress).toHaveBeenCalledWith(expect.objectContaining({ raw: entry }));
  });

  it('Complete Profile → Vaccination (Step4 route) also passes the milestone tap through', async () => {
    const onMilestonePress = jest.fn();
    const r = await render(
      <CompleteProfileStep4Screen memberId="m1" onMilestonePress={onMilestonePress} />,
    );
    const inner = r.root.findByType(VaccinationScreen);
    expect(inner.props.onMilestonePress).toBe(onMilestonePress);
  });

  it('shows the photos and who added it, read from the Pulse milestone', async () => {
    const list = jest.spyOn(pulseServices, 'listMilestones').mockResolvedValue({
      success: true,
      milestones: [
        {
          id: entry.id,
          title: 'Got grade',
          isFamily: false,
          achievedOn: entry.achievedOn,
          photos: ['https://cdn.example/p1.webp', 'https://cdn.example/p2.webp'],
          addedBy: { memberId: 'mem-1', fullName: 'Priya' },
          reactions: {} as any,
        },
      ],
      nextCursor: null,
    } as any);
    const r = await render(<LifeMilestoneDetailScreen memberId="m1" milestone={entry} />);
    expect(list).toHaveBeenCalledWith({ memberId: 'm1', limit: 100 });
    expect(texts(r)).toEqual(expect.arrayContaining(['PHOTOS', 'Added by', 'Priya']));
    const photoButtons = r.root
      .findAllByType(TouchableOpacity)
      .filter((t) => String(t.props.accessibilityLabel || '').startsWith('Milestone photo'));
    expect(photoButtons).toHaveLength(2);
  });

  it('does not ask Pulse for a milestone that is only in the Life Profile', async () => {
    const list = jest.spyOn(pulseServices, 'listMilestones');
    const r = await render(
      <LifeMilestoneDetailScreen memberId="m1" milestone={{ ...entry, sharedToPulse: false }} />,
    );
    expect(list).not.toHaveBeenCalled();
    expect(texts(r)).not.toContain('PHOTOS');
  });

  it('shows the milestone and deletes it after confirming', async () => {
    jest.spyOn(pulseServices, 'listMilestones').mockResolvedValue({ success: true, milestones: [] } as any);
    const del = jest.spyOn(lifeProfileServices, 'deleteGrowthMilestone').mockResolvedValue({});
    const onDeleted = jest.fn();
    const r = await render(
      <LifeMilestoneDetailScreen memberId="m1" milestone={entry} onDeleted={onDeleted} />,
    );
    expect(texts(r)).toEqual(
      expect.arrayContaining(['Got grade', 'Other', 'Milestone date', '15 Dec 2026', 'Shared in Pulse']),
    );

    await press(r, 'Delete milestone');
    const confirm = r.root
      .findAllByType(TouchableOpacity)
      .filter((t) => t.findAll((n) => n.props.children === 'Delete').length > 0)
      .pop();
    await ReactTestRenderer.act(async () => {
      await confirm!.props.onPress();
    });
    expect(del).toHaveBeenCalledWith(entry.id);
    expect(onDeleted).toHaveBeenCalled();
  });
});

