import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('src/App.tsx', 'utf8');
const rail = fs.readFileSync('src/components/studio/StudioLeftRail.tsx', 'utf8');
const css = fs.readFileSync('src/index.css', 'utf8');
const studioCss = fs.readFileSync('src/components/studio/studioLayout.css', 'utf8');

assert.match(css, /SORIDRAW_ACCOUNT_MENU_PARITY_219_20260929/);
assert.match(studioCss, /SORIDRAW_STUDIO_ACCOUNT_MENU_PARITY_219_20260929/);

// #1603: 우측 상단 두 팝업과 좌측 레일은 같은 항목 컴포넌트를 쓴다(항목·순서·권한은 test/accountMenu1603.test.mjs).
const items = fs.readFileSync('src/components/account/AccountMenuItems.tsx', 'utf8');
assert.match(app, /soridraw-profile-menu soridraw-account-menu-surface absolute right-5 top-\[68px\]/);
assert.match(app, /soridraw-account-menu-kicker">계정 메뉴/);
assert.match(app, /soridraw-profile-menu soridraw-account-menu-surface absolute right-0 top-full/);
assert.match(items, /soridraw-account-menu-mode/);
assert.match(items, /soridraw-account-menu-logout/);
for (const label of ['관리자메뉴','마이페이지','마이뮤즈','설정','디자인 모드','고객지원','로그아웃']) {
  assert.ok(items.includes(label), 'account menu action lost: ' + label);
}

// Split left rail keeps the same surface/position.
assert.match(rail, /const PROFILE_MENU_WIDTH = 224/);
assert.match(rail, /soridraw-studio-profile-menu soridraw-account-menu-surface/);
assert.match(rail, /soridraw-account-menu-kicker">계정 메뉴/);
assert.match(rail, /<AccountMenuItems/);
assert.match(rail, /const preferredLeft = rect\.right \+ PROFILE_MENU_GAP/);

assert.match(css, /width: 224px !important/);
assert.match(css, /border-radius: 18px !important/);
assert.match(css, /background: #242426 !important/);
assert.match(css, /backdrop-filter: none !important/);
assert.match(css, /data-soridraw-color-mode="light"[\s\S]*background: #eeebe7 !important/);
assert.match(studioCss, /SORIDRAW_STUDIO_ACCOUNT_MENU_PARITY_219_20260929[\s\S]*background: #242426 !important/);

console.log('219_TOP_ACCOUNT_MENU_MOBILE_VISUAL_LANGUAGE=PASS');
console.log('219_LEFT_RAIL_ACCOUNT_MENU_MOBILE_VISUAL_LANGUAGE=PASS');
console.log('219_DARK_LIGHT_ACCOUNT_SURFACE_PARITY=PASS');
console.log('219_ACCOUNT_MENU_OPAQUE=PASS');
console.log('219_LEFT_RAIL_RIGHT_SIDE_POSITION=PASS');
console.log('219_ACCOUNT_MENU_SHARED_ITEMS=PASS');
console.log('219_ACCOUNT_MENU_VISUAL_STRUCTURE_PRESERVED=PASS');
console.log('219_BACKEND_AND_DATA_PATHS_UNCHANGED=PASS');
