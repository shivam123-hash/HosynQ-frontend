import { describeScanError } from '../src/screens/mainScreens/addFlow/scanErrorMessages';

describe('describeScanError', () => {
  it('maps a dropped connection to "Couldn’t connect" with retry', () => {
    const info = describeScanError({ message: 'Network Error', code: 'ERR_NETWORK' });
    expect(info).toMatchObject({ kind: 'network', title: 'Couldn’t connect', canRetry: true });
    expect(info.message).not.toMatch(/Network Error/);
  });

  it('maps an axios timeout to "taking too long"', () => {
    expect(describeScanError({ message: 'timeout of 60000ms exceeded', code: 'ECONNABORTED' }).kind).toBe('timeout');
  });

  it('maps 429 (scan limit) to a wait message', () => {
    expect(describeScanError({ response: { status: 429, data: {} } })).toMatchObject({ kind: 'rateLimited', canRetry: true });
  });

  it('maps 503 to "Scanning isn’t available"', () => {
    expect(describeScanError({ response: { status: 503, data: {} } }).title).toBe('Scanning isn’t available');
  });

  it('maps an expired scan on save to "scan again", without retry', () => {
    const info = describeScanError(
      { response: { status: 400, data: { message: 'Scan abc has expired, was replaced by a newer scan, or belongs to another member. Scan the document again.' } } },
      'save',
    );
    expect(info).toMatchObject({ kind: 'expired', canRetry: false });
  });

  it('keeps a plain server sentence for other 4xx, joining validation arrays', () => {
    const info = describeScanError({ response: { status: 400, data: { message: ['today must be a date'] } } });
    expect(info).toMatchObject({ kind: 'badFile', message: 'today must be a date', canRetry: false });
  });

  it('maps 5xx to a generic server message with retry', () => {
    expect(describeScanError({ response: { status: 500, data: { message: 'Internal server error' } } })).toMatchObject({
      kind: 'server',
      canRetry: true,
    });
  });
});
