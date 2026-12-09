import { Dimensions, StyleSheet } from 'react-native';

const { width } = Dimensions.get('window');
export const DRAWER_WIDTH = Math.min(width * 0.82, 330);

export const sideMenuStyles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    flexDirection: 'row',
  },
  // Absolute so the drawer can slide over it; the dim fades on its own.
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  backdropPress: {
    flex: 1,
  },
  drawerContainer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: DRAWER_WIDTH,
    backgroundColor: '#0D1D34',
    borderTopRightRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 16,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#5C3A21',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#294060',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
  },
  profileInfo: {
    flex: 1,
    marginLeft: 14,
  },
  userName: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  familySubtitle: {
    fontSize: 12,
    color: '#8A97AB',
  },
  premiumCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#122440',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#F0923A',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 18,
    marginBottom: 10,
  },
  premiumIconBox: {
    marginRight: 10,
  },
  premiumContent: {
    flex: 1,
  },
  premiumTitle: {
    fontSize: 14,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  premiumSubtitle: {
    fontSize: 11,
    color: '#8A97AB',
    marginTop: 2,
  },
  premiumManageText: {
    fontSize: 13,
    fontFamily: 'Roboto-Bold',
    color: '#F0923A',
    marginLeft: 8,
  },
  menuScroll: {
    flex: 1,
  },
  menuScrollContent: {
    paddingVertical: 8,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  menuIconBox: {
    width: 28,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  menuTitle: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Roboto-Medium',
    color: '#FFFFFF',
    marginLeft: 6,
  },
  menuBadgeText: {
    fontSize: 13,
    color: '#8A97AB',
    marginRight: 6,
  },
  bottomSection: {
    borderTopWidth: 1,
    borderTopColor: '#1F3352',
    paddingTop: 14,
  },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  logoutText: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: '#F0923A',
    marginLeft: 10,
  },
  versionText: {
    fontSize: 12,
    color: '#5D6C83',
    marginTop: 8,
  },
});
