import {
  mapPulseMember,
  pulseStateLabel,
  pulseSummaryText,
} from '../src/screens/mainScreens/homeScreen/familyPulseMapping';

describe('Home family pulse mapping', () => {
  it('labels every sharing state the API sends', () => {
    expect(pulseStateLabel('SHARING')).toBe('Sharing location');
    expect(pulseStateLabel('PAUSED')).toBe('Paused');
    expect(pulseStateLabel('OFF')).toBe('Location off');
    expect(pulseStateLabel('NO_APP')).toBe('Not on HosynQ yet');
    expect(pulseStateLabel('SOMETHING_NEW')).toBe('Location off');
  });

  it('maps the members from the Home response', () => {
    const me = mapPulseMember(
      { memberId: 'a', fullName: null, isMe: true, state: 'OFF', place: null },
      0,
      'Priya',
    );
    expect(me).toMatchObject({ id: 'a', name: 'Priya (You)', initials: 'P', status: 'Location off', location: '' });

    const myra = mapPulseMember(
      { memberId: 'b', fullName: 'Myra Sharma', isMe: false, state: 'NO_APP' },
      1,
      'Priya',
    );
    expect(myra).toMatchObject({ name: 'Myra', initials: 'M', status: 'Not on HosynQ yet', isSafe: false });
  });

  it('never shows "You (You)"', () => {
    expect(mapPulseMember({ fullName: null, isMe: true }, 0, 'You').name).toBe('You');
    expect(mapPulseMember({ fullName: null, isMe: true }, 0, undefined).name).toBe('You');
    expect(mapPulseMember({ fullName: 'Rohan Mehta', isMe: true }, 0, 'Priya').name).toBe('Rohan (You)');
  });

  it('summarises who is sharing their location', () => {
    expect(pulseSummaryText({ sharing: 0, members: 2 })).toBe('No one is sharing location');
    expect(pulseSummaryText({ sharing: 1, members: 3 })).toBe('1 of 3 sharing location');
    expect(pulseSummaryText({ sharing: 2, members: 2 })).toBe('Everyone is sharing location');
    expect(pulseSummaryText(undefined)).toBeUndefined();
  });
});
