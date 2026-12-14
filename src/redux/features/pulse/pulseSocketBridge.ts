import { getStore } from '../../storeRegistry';
import chatSocket from '../../../services/chatSocket';
import { pulseReactionReceived } from './pulseSlice';

let unsubscribe: (() => void) | null = null;

const getMyMemberId = (state: any): string | undefined =>
  state.family?.myMemberId ||
  state.family?.myFamilyData?.family?.myMemberId ||
  state.family?.family?.myMemberId ||
  state.baseProfile?.user?.memberId ||
  state.baseProfile?.user?.myMemberId ||
  state.pulse?.home?.moods?.members?.find((m: any) => m?.isMe || m?.isYou)
    ?.memberId;

/**
 * Live Family Pulse reactions over the existing family socket.
 * A reaction by someone else patches only that appreciation / milestone in Redux:
 * no API call and no reload of the Pulse screen.
 * Safe to call many times; it subscribes once.
 */
export const initPulseSocketBridge = () => {
  if (!getStore()) return;

  chatSocket.connect();

  if (unsubscribe) return;
  unsubscribe = chatSocket.onPulseReaction((data) => {
    const store = getStore();
    if (!store || !data?.id || !data.reactions) return;
    store.dispatch(
      pulseReactionReceived({
        kind: data.kind === 'milestone' ? 'milestone' : 'appreciation',
        id: data.id,
        actorMemberId: data.actorMemberId,
        myMemberId: getMyMemberId(store.getState()),
        reactions: data.reactions,
      })
    );
  });
};

export const teardownPulseSocketBridge = () => {
  unsubscribe?.();
  unsubscribe = null;
};
