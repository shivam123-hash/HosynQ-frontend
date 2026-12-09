/** Everything the drawer can open. Each key has a matching on… callback on SideMenuModal. */
export type SideMenuAction =
  | 'myProfile'
  | 'notifications'
  | 'privacyConsent'
  | 'security'
  | 'subscription'
  | 'account'
  | 'helpSupport'
  | 'policies'
  | 'about'
  | 'logout';

export interface SideMenuItemConfig {
  action: SideMenuAction;
  icon: string;
  title: string;
  badge?: string;
}

/** The list rows, top to bottom. Add or reorder rows here, not in the components. */
export const SIDE_MENU_ITEMS: SideMenuItemConfig[] = [
  { action: 'myProfile', icon: 'user', title: 'My profile' },
  { action: 'notifications', icon: 'bell', title: 'Notifications' },
  { action: 'privacyConsent', icon: 'shield', title: 'Privacy and consent' },
  { action: 'security', icon: 'lock', title: 'Security' },
  { action: 'subscription', icon: 'award', title: 'Subscription', badge: 'Premium' },
  { action: 'account', icon: 'sun', title: 'Account' },
  { action: 'helpSupport', icon: 'message-square', title: 'Help and support' },
  { action: 'policies', icon: 'file-text', title: 'Policies' },
  { action: 'about', icon: 'info', title: 'About HosynQ' },
];
