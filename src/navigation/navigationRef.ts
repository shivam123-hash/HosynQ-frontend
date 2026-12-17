import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootStackParamList } from './types';
import { pulseParamsFromNotification } from './pulseNotificationRoute';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

export function navigateFromNotification(
  data?: Record<string, any> | null
): void {
  if (!navigationRef.isReady()) return;

  const type = String(data?.type || data?.kind || '').toUpperCase();

  try {
    // Family Pulse (poll, milestone, appreciation, mood): its own screen.
    const pulse = pulseParamsFromNotification(type, data);
    if (pulse) {
      navigationRef.navigate('FamilyPulse', { ...pulse, launchId: Date.now() });
      return;
    }
    if (type.includes('JOIN_REQUEST')) {
      navigationRef.navigate('JoinRequests' as any);
      return;
    }
    if (
      type.includes('INVITE_ACCEPTED') ||
      type.includes('INVITE_DECLINED') ||
      type.includes('MEMBER')
    ) {
      navigationRef.navigate('Members' as any);
      return;
    }
    if (type.includes('TASK')) {
      navigationRef.navigate('Home', { initialTab: 'tasks' });
      return;
    }
    if (type.includes('EVENT') || type.includes('CALENDAR')) {
      navigationRef.navigate('Home', { initialTab: 'calendar' });
      return;
    }
    if (type.includes('CHAT') || type.includes('MESSAGE')) {
      navigationRef.navigate('Home', { initialTab: 'chat' });
      return;
    }
    if (type.includes('REMINDER')) {
      navigationRef.navigate('Reminders' as any);
      return;
    }
    if (type.includes('BRIEF')) {
      navigationRef.navigate('YourBrief' as any);
      return;
    }
    navigationRef.navigate('Notifications');
  } catch {
    try {
      navigationRef.navigate('Notifications');
    } catch {
      // ignore navigation error if stack isn't mounted yet
    }
  }
}
