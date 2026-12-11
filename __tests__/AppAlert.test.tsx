import React from 'react';
import { Alert, Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import {
  AppAlertHost,
  appAlert,
  useLocalAppAlert,
  AppAlertFn,
} from '../src/components/AppAlert';

// AppDialog is wrapped in memo, so find it by its own props instead of its type.
const dialogs = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.props.onPrimaryPress === 'function', { deep: false });
const dialog = (r: ReactTestRenderer.ReactTestRenderer) => dialogs(r)[0];

const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

describe('appAlert', () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;

  beforeEach(() => {
    act(() => {
      renderer = ReactTestRenderer.create(<AppAlertHost />);
    });
  });

  afterEach(() => {
    act(() => renderer.unmount());
  });

  it('shows the app dialog, not the system alert', () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    act(() => appAlert('Couldn’t save', 'Please try again.'));

    const shown = dialog(renderer);
    expect(shown.props.title).toBe('Couldn’t save');
    expect(shown.props.description).toBe('Please try again.');
    expect(shown.props.type).toBe('warning');
    expect(shown.props.primaryButtonText).toBe('OK');
    expect(alertSpy).not.toHaveBeenCalled();

    act(() => shown.props.onPrimaryPress());
    expect(dialogs(renderer)).toHaveLength(0);
    alertSpy.mockRestore();
  });

  it('maps a destructive confirm to danger + Cancel, and runs the chosen action', () => {
    const onDelete = jest.fn();
    act(() =>
      appAlert('Delete vaccine?', 'This can’t be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: onDelete },
      ]),
    );
    const shown = dialog(renderer);
    expect(shown.props.type).toBe('danger');
    expect(shown.props.primaryButtonText).toBe('Delete');
    expect(shown.props.primaryButtonVariant).toBe('danger');
    expect(shown.props.secondaryButtonText).toBe('Cancel');

    act(() => shown.props.onPrimaryPress());
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('lists several options and keeps Cancel underneath', () => {
    const pick = jest.fn();
    act(() =>
      appAlert('Select Dose', 'Choose dose type', [
        { text: 'Dose 1', onPress: () => pick('Dose 1') },
        { text: 'Dose 2', onPress: () => pick('Dose 2') },
        { text: 'Booster', onPress: () => pick('Booster') },
        { text: 'Cancel', style: 'cancel' },
      ]),
    );
    expect(texts(renderer)).toEqual(expect.arrayContaining(['Dose 1', 'Dose 2', 'Booster', 'Cancel']));

    const option = renderer.root.findByProps({ accessibilityLabel: 'Dose 2' });
    act(() => option.props.onPress());
    expect(pick).toHaveBeenCalledWith('Dose 2');
    expect(dialogs(renderer)).toHaveLength(0);
  });

  it('shows alerts one after another', () => {
    act(() => {
      appAlert('First');
      appAlert('Second');
    });
    expect(dialog(renderer).props.title).toBe('First');
    act(() => dialog(renderer).props.onPrimaryPress());
    expect(dialog(renderer).props.title).toBe('Second');
    act(() => dialog(renderer).props.onPrimaryPress());
  });
});

describe('useLocalAppAlert', () => {
  let raise: AppAlertFn;
  const Screen = () => {
    const { alert, alertHost } = useLocalAppAlert();
    raise = alert;
    return <>{alertHost}</>;
  };

  it('draws the dialog in place (no native Modal) and runs the pressed action', () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    const onDelete = jest.fn();
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      renderer = ReactTestRenderer.create(<Screen />);
    });
    expect(dialogs(renderer)).toHaveLength(0);

    act(() =>
      raise('Delete list?', 'This can’t be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: onDelete },
      ])
    );
    expect(dialog(renderer).props.asModal).toBe(false);
    expect(texts(renderer)).toContain('Delete list?');
    expect(alertSpy).not.toHaveBeenCalled();

    act(() => dialog(renderer).props.onPrimaryPress());
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(dialogs(renderer)).toHaveLength(0);

    act(() => renderer.unmount());
    alertSpy.mockRestore();
  });

  it('shows queued alerts one after another', () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      renderer = ReactTestRenderer.create(<Screen />);
    });
    act(() => {
      raise('First');
      raise('Second');
    });
    expect(texts(renderer)).toContain('First');
    act(() => dialog(renderer).props.onPrimaryPress());
    expect(texts(renderer)).toContain('Second');
    act(() => renderer.unmount());
  });
});
