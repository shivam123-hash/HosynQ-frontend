import { io, Socket } from 'socket.io-client';
import { AppState, AppStateStatus } from 'react-native';
import { API_SOCKET_CHAT_URL } from '../redux/endPoints/endPoints';
import { tokenService } from '../units/TokenServices';
import { ApiChatMessage, ApiChatReactionGroup } from './chatServices';

export type ChatMessageCallback = (message: ApiChatMessage) => void;
export type ChatReactionCallback = (data: {
  threadId: string;
  messageId: string;
  reactions: ApiChatReactionGroup[];
}) => void;
export type ChatReadCallback = (data: {
  threadId: string;
  memberId: string;
  lastReadAt: string;
}) => void;
/** Live Family Pulse reaction change, sent to every family member. No `mine`: each device keeps its own. */
export type PulseReactionEvent = {
  kind: 'appreciation' | 'milestone';
  id: string;
  actorMemberId?: string;
  reactions: {
    total: number;
    counts: Array<{ reaction: string; count: number }>;
    memberIds?: string[];
  };
};
export type PulseReactionCallback = (data: PulseReactionEvent) => void;
export type ChatErrorCallback = (error: { message?: string }) => void;
export type ChatReconnectCallback = () => void;

class ChatSocketManager {
  private socket: Socket | null = null;
  private currentToken: string | null = null;
  private appStateSubscription: any = null;
  private messageListeners = new Set<ChatMessageCallback>();
  private reactionListeners = new Set<ChatReactionCallback>();
  private readListeners = new Set<ChatReadCallback>();
  private pulseReactionListeners = new Set<PulseReactionCallback>();
  private errorListeners = new Set<ChatErrorCallback>();
  private reconnectListeners = new Set<ChatReconnectCallback>();
  private isConnecting: boolean = false;

  constructor() {
    this.setupAppStateListener();
  }

  /**
   * Monitor app foreground/background transitions.
   * On coming back to foreground ('active'), reconnect if needed and trigger refresh.
   */
  private setupAppStateListener() {
    this.appStateSubscription = AppState.addEventListener(
      'change',
      (nextAppState: AppStateStatus) => {
        if (nextAppState === 'active') {
          if (!this.socket || !this.socket.connected) {
            this.connect(this.currentToken || undefined);
          }
          // Notify active screens to sync missed messages
          this.notifyReconnect();
        }
      }
    );
  }

  /**
   * Connect to Socket.IO namespace (/chat).
   * Endpoint: ${API_SOCKET_CHAT_URL} (without /api/v1).
   */
  public async connect(token?: string): Promise<Socket | null> {
    if (this.isConnecting) {
      return this.socket;
    }

    const authToken = token || (await tokenService.getAccessToken());
    if (!authToken) {
      return null;
    }

    this.currentToken = authToken;

    // If already connected with same token, keep alive
    if (this.socket?.connected) {
      return this.socket;
    }

    this.isConnecting = true;

    try {
      if (this.socket) {
        this.socket.removeAllListeners();
        this.socket.disconnect();
      }

      this.socket = io(API_SOCKET_CHAT_URL, {
        transports: ['websocket', 'polling'],
        auth: { token: authToken },
        reconnection: true,
        reconnectionAttempts: 20,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 20000,
      });

      this.bindSocketEvents();
      return this.socket;
    } catch {
      return null;
    } finally {
      this.isConnecting = false;
    }
  }

  /**
   * Bind server socket events to subscriber callbacks
   */
  private bindSocketEvents() {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      this.notifyReconnect();
    });

    this.socket.on('disconnect', () => {
    });

    this.socket.on('connect_error', () => {
    });

    // 1. New incoming message
    this.socket.on('chat:message', (message: ApiChatMessage) => {
      this.messageListeners.forEach((listener) => {
        try {
          listener(message);
        } catch {
        }
      });
    });

    // 2. Reaction changed (added/updated/removed)
    this.socket.on('chat:reaction', (data: { threadId: string; messageId: string; reactions: ApiChatReactionGroup[] }) => {
      this.reactionListeners.forEach((listener) => {
        try {
          listener(data);
        } catch {
        }
      });
    });

    // 3. Thread read receipt (✓✓)
    this.socket.on('chat:read', (data: { threadId: string; memberId: string; lastReadAt: string }) => {
      this.readListeners.forEach((listener) => {
        try {
          listener(data);
        } catch {
        }
      });
    });

    // 5. Family Pulse reaction changed by someone in the family
    this.socket.on('pulse:reaction', (data: PulseReactionEvent) => {
      this.pulseReactionListeners.forEach((listener) => {
        try {
          listener(data);
        } catch {
        }
      });
    });

    // 4. Token expired / auth error
    this.socket.on('chat:error', (error: { message?: string }) => {
      this.errorListeners.forEach((listener) => {
        try {
          listener(error);
        } catch {
        }
      });
    });
  }

  /**
   * Called when access token refreshes. Reconnects an open socket with the new token;
   * does not open a new connection if chat was never started.
   */
  public updateToken(newToken: string) {
    if (!newToken || !this.socket) return;
    this.currentToken = newToken;
    this.socket.disconnect();
    this.socket.auth = { token: newToken };
    this.socket.connect();
  }

  /**
   * Disconnect socket cleanly on user logout
   */
  public disconnect() {
    this.currentToken = null;
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }

  /**
   * Check if socket is currently connected
   */
  public isConnected(): boolean {
    return Boolean(this.socket && this.socket.connected);
  }

  private notifyReconnect() {
    this.reconnectListeners.forEach((cb) => {
      try {
        cb();
      } catch {
      }
    });
  }

  // --- Subscriptions ---

  public onMessage(callback: ChatMessageCallback): () => void {
    this.messageListeners.add(callback);
    return () => this.messageListeners.delete(callback);
  }

  public onReaction(callback: ChatReactionCallback): () => void {
    this.reactionListeners.add(callback);
    return () => this.reactionListeners.delete(callback);
  }

  public onRead(callback: ChatReadCallback): () => void {
    this.readListeners.add(callback);
    return () => this.readListeners.delete(callback);
  }

  public onPulseReaction(callback: PulseReactionCallback): () => void {
    this.pulseReactionListeners.add(callback);
    return () => this.pulseReactionListeners.delete(callback);
  }

  public onError(callback: ChatErrorCallback): () => void {
    this.errorListeners.add(callback);
    return () => this.errorListeners.delete(callback);
  }

  public onReconnect(callback: ChatReconnectCallback): () => void {
    this.reconnectListeners.add(callback);
    return () => this.reconnectListeners.delete(callback);
  }

  public destroy() {
    this.disconnect();
    this.appStateSubscription?.remove?.();
    this.messageListeners.clear();
    this.reactionListeners.clear();
    this.readListeners.clear();
    this.pulseReactionListeners.clear();
    this.errorListeners.clear();
    this.reconnectListeners.clear();
  }
}

export const chatSocket = new ChatSocketManager();
export default chatSocket;
