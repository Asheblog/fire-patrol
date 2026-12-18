const Taro = {
  getStorageSync: (...args) => globalThis.__mpMocks.getStorageSync(...args),
  setStorageSync: (...args) => globalThis.__mpMocks.setStorageSync(...args),
  removeStorageSync: (...args) => globalThis.__mpMocks.removeStorageSync(...args),
  request: (options) => Promise.resolve(globalThis.__mpMocks.request(options)),
  uploadFile: (options) => Promise.resolve(globalThis.__mpMocks.uploadFile(options)),
  reLaunch: (options) => Promise.resolve(globalThis.__mpMocks.reLaunch(options)),
};

export default Taro;
