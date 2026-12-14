import pulseReducer, {
  fetchPulseHomeThunk,
  createAppreciationThunk,
  reactToAppreciationThunk,
} from '../src/redux/features/pulse/pulseSlice';
import vaultReducer, { fetchVaultHomeThunk } from '../src/redux/features/vault/vaultSlice';
import { isCacheFresh } from '../src/redux/cacheFreshness';

describe('Pulse home cache (open Pulse without refetching)', () => {
  const loaded = () =>
    pulseReducer(undefined, fetchPulseHomeThunk.fulfilled({ moods: {} } as any, 'r'));

  it('is fresh right after loading, so reopening skips the API', () => {
    const s = loaded();
    expect(isCacheFresh(s.homeFetchedAt, s.homeStale)).toBe(true);
  });

  it('a refresh in the background keeps the content (no skeleton flag reset)', () => {
    const s = pulseReducer(loaded(), fetchPulseHomeThunk.pending('r2'));
    expect(s.hasLoadedHome).toBe(true);
    expect(s.home).not.toBeNull();
  });

  it('a new post marks it stale; a reaction (patched in place) does not', () => {
    const afterPost = pulseReducer(
      loaded(),
      createAppreciationThunk.fulfilled({} as any, 'r', {} as any)
    );
    expect(afterPost.homeStale).toBe(true);

    const afterReaction = pulseReducer(
      loaded(),
      reactToAppreciationThunk.fulfilled({ id: 'a', reactions: {} as any }, 'r', {
        id: 'a',
        reaction: 'LOVE',
      })
    );
    expect(afterReaction.homeStale).toBe(false);
  });
});

describe('Vault home cache', () => {
  it('records when the home arrived', () => {
    const s = vaultReducer(undefined, fetchVaultHomeThunk.fulfilled({} as any, 'r', 30));
    expect(isCacheFresh(s.homeFetchedAt, s.homeStale)).toBe(true);
  });
});
