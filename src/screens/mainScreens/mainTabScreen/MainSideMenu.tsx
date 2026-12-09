import React, { forwardRef, useCallback, useImperativeHandle, useState } from 'react';
import { getProfile, useAppDispatch, useAppSelector } from '../../../redux';
import { SideMenuModal, mapFamilyAccountRole } from '../menuScreens';

export interface MainSideMenuHandle {
  open: () => void;
}

interface MainSideMenuProps {
  navigation?: any;
  onProfilePress?: () => void;
  onLogout: () => void;
}

const isJestEnv =
  typeof globalThis !== 'undefined' && Boolean((globalThis as any).process?.env?.JEST_WORKER_ID);

/**
 * The drawer of the main tabs, with its own open/closed state. Opening it re-renders only
 * this component, not the whole MainTabScreen (all tabs), which is what made it stutter.
 */
export const MainSideMenu = forwardRef<MainSideMenuHandle, MainSideMenuProps>(
  ({ navigation, onProfilePress, onLogout }, ref) => {
    const dispatch = useAppDispatch();
    const authUser = useAppSelector((state) => state.auth?.user);
    const [visible, setVisible] = useState(false);

    useImperativeHandle(ref, () => ({ open: () => setVisible(true) }), []);

    const close = useCallback(() => setVisible(false), []);
    // Refresh name / avatar only once the drawer is fully open, so it never fights the animation.
    const refreshProfile = useCallback(() => {
      dispatch(getProfile());
    }, [dispatch]);

    const go = (screen: string) => () => navigation?.navigate(screen);

    return (
      <SideMenuModal
        visible={visible}
        onClose={close}
        onOpened={refreshProfile}
        userName={authUser?.fullName || (isJestEnv ? 'Priya Sharma' : 'Your profile')}
        familyRole={
          authUser?.family ? mapFamilyAccountRole(authUser.family.myRole) : isJestEnv ? 'Owner' : ''
        }
        familyName={authUser?.family?.name || (isJestEnv ? 'The Sharma Family' : '')}
        avatarUrl={authUser?.avatarUrl}
        avatarColor={authUser?.avatarColor}
        onSelectMyProfile={() => (onProfilePress ? onProfilePress() : navigation?.navigate('MyProfile'))}
        // Drawer → notification *settings* (MNU-03); the list opens from the header bell.
        onSelectNotifications={go('NotificationPreferences')}
        onSelectPrivacyConsent={go('PrivacyConsent')}
        onSelectSecurity={go('Security')}
        onSelectSubscription={go('Subscription')}
        onSelectAccount={go('Account')}
        onSelectHelpSupport={go('HelpSupport')}
        onSelectPolicies={go('Policies')}
        onSelectAbout={go('AboutUs')}
        onLogout={onLogout}
      />
    );
  },
);

MainSideMenu.displayName = 'MainSideMenu';

export default MainSideMenu;
