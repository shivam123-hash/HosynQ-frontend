import React from 'react';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store } from '../src/redux/store';
import { setMyFamilyData } from '../src/redux/features/family/familySlice';
import tasksServices from '../src/services/tasksServices';
import {
  CreateTaskModal,
  AssigneesAndViewersModal,
  RepeatModal,
  EditRepeatingConfirmModal,
} from '../src/screens/mainScreens/tasksScreen/components';
import {
  mapRepeatFromBackend,
  mapRepeatToBackend,
} from '../src/screens/mainScreens/tasksScreen/taskApiHelpers';

const ROHAN_ID = '11111111-1111-4111-8111-111111111111';
const TASK_ID = '22222222-2222-4222-8222-222222222222';

const initialMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const render = async (element: React.ReactElement) => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <Provider store={store}>
        <SafeAreaProvider initialMetrics={initialMetrics}>{element}</SafeAreaProvider>
      </Provider>
    );
  });
  return renderer!;
};

const pressButtonWithText = async (
  renderer: ReactTestRenderer.ReactTestRenderer,
  label: string
) => {
  const button = renderer.root
    .findAllByType(TouchableOpacity)
    .find((b) => {
      const texts = b.findAllByType(Text).map((t) => t.props.children);
      return texts.includes(label) && !b.props.disabled;
    });
  expect(button).toBeDefined();
  await ReactTestRenderer.act(async () => {
    button!.props.onPress();
  });
};

const scopeDialog = (renderer: ReactTestRenderer.ReactTestRenderer) =>
  renderer.root.findAllByType(EditRepeatingConfirmModal)[0];

describe('Task repeat scope (TSK-20) in Create / Edit task', () => {
  let createSpy: jest.SpyInstance;
  let updateSpy: jest.SpyInstance;

  beforeEach(() => {
    store.dispatch(
      setMyFamilyData({
        inFamily: true,
        pendingRequest: null,
        family: {
          id: 'fam-1',
          name: 'Test family',
          myRole: 'FAMILY_OWNER',
          myMemberId: 'me-id',
          members: [
            { memberId: 'me-id', fullName: 'Shivam', role: 'FAMILY_OWNER', isYou: true },
            { memberId: ROHAN_ID, fullName: 'Rohan', role: 'ADULT_MEMBER', isYou: false },
          ],
        },
      } as any)
    );
    createSpy = jest
      .spyOn(tasksServices, 'createTask')
      .mockResolvedValue({ success: true, task: { id: TASK_ID } } as any);
    updateSpy = jest
      .spyOn(tasksServices, 'updateTask')
      .mockResolvedValue({ success: true, task: { id: TASK_ID } } as any);
  });

  afterEach(() => {
    createSpy.mockRestore();
    updateSpy.mockRestore();
  });

  const fillNewTask = async (renderer: ReactTestRenderer.ReactTestRenderer) => {
    const titleInput = renderer.root
      .findAllByType(TextInput)
      .find((i) => i.props.placeholder === 'e.g. Book train tickets to Jaipur');
    await ReactTestRenderer.act(async () => {
      titleInput!.props.onChangeText('Pay electricity bill');
    });
    const assignees = renderer.root.findAllByType(AssigneesAndViewersModal)[0];
    await ReactTestRenderer.act(async () => {
      assignees.props.onSave(['Rohan'], 'everyone', 'Everyone in the family');
    });
  };

  it('create: picking a repeat asks for scope and sends repeat + scope', async () => {
    const renderer = await render(
      <CreateTaskModal visible={true} onClose={jest.fn()} onCreateTask={jest.fn()} />
    );
    await fillNewTask(renderer);

    expect(scopeDialog(renderer).props.visible).toBe(false);
    await ReactTestRenderer.act(async () => {
      renderer.root.findAllByType(RepeatModal)[0].props.onSave('Every week');
    });
    expect(scopeDialog(renderer).props.visible).toBe(true);

    await ReactTestRenderer.act(async () => {
      scopeDialog(renderer).props.onConfirm('this_only');
    });
    expect(scopeDialog(renderer).props.visible).toBe(false);

    await pressButtonWithText(renderer, 'Create task');
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        repeat: 'WEEKLY',
        scope: 'THIS_ONE',
        assigneeMemberIds: [ROHAN_ID],
      })
    );
  });

  it("create: \"Doesn't repeat\" opens no dialog and sends neither repeat nor scope", async () => {
    const renderer = await render(
      <CreateTaskModal visible={true} onClose={jest.fn()} onCreateTask={jest.fn()} />
    );
    await fillNewTask(renderer);

    await ReactTestRenderer.act(async () => {
      renderer.root.findAllByType(RepeatModal)[0].props.onSave('Doesn’t repeat');
    });
    expect(scopeDialog(renderer).props.visible).toBe(false);

    await pressButtonWithText(renderer, 'Create task');
    const payload = createSpy.mock.calls[0][0];
    expect(payload.repeat).toBeUndefined();
    expect(payload.scope).toBeUndefined();
  });

  it('create: cancelling the scope dialog keeps the previous repeat', async () => {
    const renderer = await render(
      <CreateTaskModal visible={true} onClose={jest.fn()} onCreateTask={jest.fn()} />
    );
    await fillNewTask(renderer);

    await ReactTestRenderer.act(async () => {
      renderer.root.findAllByType(RepeatModal)[0].props.onSave('Every day');
    });
    await ReactTestRenderer.act(async () => {
      scopeDialog(renderer).props.onClose();
    });

    await pressButtonWithText(renderer, 'Create task');
    const payload = createSpy.mock.calls[0][0];
    expect(payload.repeat).toBeUndefined();
    expect(payload.scope).toBeUndefined();
  });

  const repeatingTask: any = {
    id: TASK_ID,
    title: 'Pay electricity bill',
    assignee: 'Rohan',
    repeat: 'Every month',
    dueDate: '31 Oct',
    category: 'finance',
    priority: 'high',
  };

  it('edit: saving a repeating task asks for scope; "Only this one" sends THIS_ONE without repeat', async () => {
    const renderer = await render(
      <CreateTaskModal
        visible={true}
        onClose={jest.fn()}
        onCreateTask={jest.fn()}
        taskToEdit={repeatingTask}
      />
    );

    await pressButtonWithText(renderer, 'Save changes');
    expect(updateSpy).not.toHaveBeenCalled();
    expect(scopeDialog(renderer).props.visible).toBe(true);
    expect(scopeDialog(renderer).props.allowThisOne).toBe(true);

    await ReactTestRenderer.act(async () => {
      scopeDialog(renderer).props.onConfirm('this_only');
    });

    expect(updateSpy).toHaveBeenCalledTimes(1);
    const [taskId, payload] = updateSpy.mock.calls[0];
    expect(taskId).toBe(TASK_ID);
    expect(payload.scope).toBe('THIS_ONE');
    expect(payload).not.toHaveProperty('repeat');
  });

  it('edit: changing the repeat rule only allows "this and all future ones"', async () => {
    const renderer = await render(
      <CreateTaskModal
        visible={true}
        onClose={jest.fn()}
        onCreateTask={jest.fn()}
        taskToEdit={repeatingTask}
      />
    );

    await ReactTestRenderer.act(async () => {
      renderer.root.findAllByType(RepeatModal)[0].props.onSave('Every week');
    });
    expect(scopeDialog(renderer).props.visible).toBe(true);
    expect(scopeDialog(renderer).props.allowThisOne).toBe(false);

    await ReactTestRenderer.act(async () => {
      scopeDialog(renderer).props.onConfirm('all_future');
    });
    await pressButtonWithText(renderer, 'Save changes');

    const [, payload] = updateSpy.mock.calls[0];
    expect(payload).toEqual(
      expect.objectContaining({ repeat: 'WEEKLY', scope: 'THIS_AND_FUTURE' })
    );
  });

  it('edit: turning repeat off clears it with THIS_AND_FUTURE and no dialog', async () => {
    const renderer = await render(
      <CreateTaskModal
        visible={true}
        onClose={jest.fn()}
        onCreateTask={jest.fn()}
        taskToEdit={repeatingTask}
      />
    );

    await ReactTestRenderer.act(async () => {
      renderer.root.findAllByType(RepeatModal)[0].props.onSave('Doesn’t repeat');
    });
    expect(scopeDialog(renderer).props.visible).toBe(false);

    await pressButtonWithText(renderer, 'Save changes');
    const [, payload] = updateSpy.mock.calls[0];
    expect(payload).toEqual(
      expect.objectContaining({ repeat: null, scope: 'THIS_AND_FUTURE' })
    );
  });

  it('edit: re-picking the current repeat opens no dialog; Save then asks once', async () => {
    const renderer = await render(
      <CreateTaskModal
        visible={true}
        onClose={jest.fn()}
        onCreateTask={jest.fn()}
        taskToEdit={repeatingTask}
      />
    );

    await ReactTestRenderer.act(async () => {
      renderer.root.findAllByType(RepeatModal)[0].props.onSave('Every month');
    });
    expect(scopeDialog(renderer).props.visible).toBe(false);

    await pressButtonWithText(renderer, 'Save changes');
    expect(scopeDialog(renderer).props.visible).toBe(true);
    expect(scopeDialog(renderer).props.allowThisOne).toBe(true);
  });

  it('edit: a task loaded as EVERY_3_MONTHS changed to monthly is a rule change', async () => {
    const renderer = await render(
      <CreateTaskModal
        visible={true}
        onClose={jest.fn()}
        onCreateTask={jest.fn()}
        taskToEdit={{ ...repeatingTask, repeat: mapRepeatFromBackend('EVERY_3_MONTHS') }}
      />
    );

    await ReactTestRenderer.act(async () => {
      renderer.root.findAllByType(RepeatModal)[0].props.onSave('Every month');
    });
    expect(scopeDialog(renderer).props.visible).toBe(true);
    expect(scopeDialog(renderer).props.allowThisOne).toBe(false);
  });
});

describe('repeat enum <-> label mapping', () => {
  it.each([
    ['DAILY', 'Every day'],
    ['WEEKLY', 'Every week'],
    ['MONTHLY', 'Every month'],
    ['EVERY_3_MONTHS', 'Every 3 months'],
    ['YEARLY', 'Every year'],
  ])('%s round-trips through its label %s', (apiValue, label) => {
    expect(mapRepeatFromBackend(apiValue)).toBe(label);
    expect(mapRepeatToBackend(label)).toBe(apiValue);
    expect(mapRepeatToBackend(apiValue)).toBe(apiValue);
  });

  it('no repeat maps to "Doesn’t repeat" and back to nothing', () => {
    expect(mapRepeatFromBackend(null)).toBe('Doesn’t repeat');
    expect(mapRepeatToBackend('Doesn’t repeat')).toBeUndefined();
  });
});
