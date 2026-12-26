// Remote Config 는 Emulator 가 없어 비활성화. flag 는 LOCAL 조작 막대가 직접 넣는다.
export const isSupported = async () => false;
export const getRemoteConfig = () => ({ settings: {}, defaultConfig: {} });
export const activate = async () => false;
export const ensureInitialized = async () => {};
export const fetchAndActivate = async () => false;
export const getString = () => '';
export const getValue = () => ({ getSource: () => 'static', asString: () => '' });
export const onConfigUpdate = () => () => {};
