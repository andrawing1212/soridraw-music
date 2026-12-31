import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

const runtimeSource = ts.transpileModule(read('src/services/themePreferences.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const bootstrapSource = [...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((match) => match[1])
  .find((script) => script.includes('soridraw_large_display_mode'));

const DEVICES = {
  windows: { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140', fine: true },
  windowsTouchLaptop: { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140', fine: true, touch: 10 },
  mac: { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', fine: true },
  windowsTablet: { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; Touch) Chrome/140', fine: false, touch: 10 },
  ipad: { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', fine: false, touch: 5 },
  ipadTrackpad: { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', fine: true, touch: 5 },
  galaxyTab: { ua: 'Mozilla/5.0 (Linux; Android 14; SM-X910) Chrome/140 Safari/537', fine: false, touch: 5 },
  galaxyTabDesktopSite: { ua: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140', fine: true, touch: 5 },
  phone: { ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile Safari/537', fine: false, touch: 5, phone: true },
};
const PC = ['windows', 'windowsTouchLaptop', 'mac'];

function environment(device, saved) {
  const storage = new Map(Object.entries(saved));
  const element = {
    dataset: {},
    classList: { toggle() {}, add() {} },
    style: { setProperty() {} },
  };
  const matchMedia = (query) => ({
    matches: query === '(pointer: fine)' || query === '(hover: hover)' ? device.fine : !device.fine,
  });
  const screen = device.phone ? { width: 390, height: 844 } : { width: 1920, height: 1080 };
  return {
    element,
    storage,
    globals: {
      navigator: { userAgent: device.ua, maxTouchPoints: device.touch ?? 0 },
      localStorage: {
        getItem: (key) => (storage.has(key) ? storage.get(key) : null),
        setItem: (key, value) => storage.set(key, String(value)),
      },
      document: { documentElement: element },
      window: { matchMedia, screen, dispatchEvent() {} },
      screen,
      matchMedia,
      CustomEvent: class {},
    },
  };
}

// First paint and the app must agree; returns that shared mode.
function resolve(deviceName, saved = {}) {
  const device = DEVICES[deviceName];

  const boot = environment(device, saved);
  vm.runInNewContext(bootstrapSource, boot.globals);
  const { soridrawTheme, soridrawColorMode } = boot.element.dataset;
  const painted = soridrawTheme === 'studio-black' ? 'studio-black' : soridrawColorMode;

  const app = environment(device, saved);
  const module = { exports: {} };
  vm.runInNewContext(runtimeSource, { ...app.globals, module, exports: module.exports });
  const mode = module.exports.readSoridrawDisplayMode();

  assert.equal(painted, mode, `first paint mismatch: ${deviceName} ${JSON.stringify(saved)}`);
  return { mode, theme: module.exports, storage: app.storage };
}

test('nothing saved: split on PC only, dark elsewhere', () => {
  for (const name of Object.keys(DEVICES)) {
    assert.equal(resolve(name).mode, PC.includes(name) ? 'studio-black' : 'dark', name);
  }
});

test('explicit saved choices are kept', () => {
  for (const name of Object.keys(DEVICES)) {
    const phone = Boolean(DEVICES[name].phone);
    const key = phone ? 'soridraw_phone_display_mode' : 'soridraw_large_display_mode';
    for (const saved of ['dark', 'light', 'studio-black']) {
      const expected = phone && saved === 'studio-black' ? 'dark' : saved;
      assert.equal(resolve(name, { [key]: saved }).mode, expected, `${name} ${saved}`);
    }
  }
});

test('legacy values are kept and never upgraded to split', () => {
  assert.equal(resolve('windows', { soridraw_app_theme: 'studio-black' }).mode, 'studio-black');
  assert.equal(resolve('windows', { soridraw_app_theme: 'classic' }).mode, 'dark');
  for (const key of ['soridraw_large_screen_color_mode', 'soridraw_color_mode', 'themeMode']) {
    assert.equal(resolve('windows', { [key]: 'light' }).mode, 'light', key);
    assert.equal(resolve('windows', { [key]: 'dark' }).mode, 'dark', key);
  }
  assert.equal(resolve('phone', { soridraw_phone_color_mode: 'light' }).mode, 'light');
});

test('first PC visit persists split and manual switching still saves', () => {
  const { theme, storage } = resolve('windows');
  theme.applyStoredSoridrawDisplayMode();
  assert.equal(storage.get('soridraw_large_display_mode'), 'studio-black');
  assert.equal(theme.cycleSoridrawDisplayMode(), 'dark');
  assert.equal(theme.readSoridrawDisplayMode(), 'dark');
  assert.equal(theme.cycleSoridrawDisplayMode(), 'light');
  assert.equal(theme.cycleSoridrawDisplayMode(), 'studio-black');
});
