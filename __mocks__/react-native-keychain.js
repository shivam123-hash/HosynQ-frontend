// In-memory Keychain for Jest.
const store = new Map();

module.exports = {
  ACCESSIBLE: {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly',
  },
  setGenericPassword: jest.fn(async (username, password, options = {}) => {
    store.set(options.service || 'default', { username, password });
    return { service: options.service || 'default', storage: 'mock' };
  }),
  getGenericPassword: jest.fn(async (options = {}) => {
    return store.get(options.service || 'default') || false;
  }),
  resetGenericPassword: jest.fn(async (options = {}) => {
    store.delete(options.service || 'default');
    return true;
  }),
  __reset: () => store.clear(),
};
