import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sources = (dir) => readdirSync(path.join(root, dir)).flatMap((name) => {
  const file = `${dir}/${name}`;
  return statSync(path.join(root, file)).isDirectory() ? sources(file) : /\.tsx?$/.test(name) ? [file] : [];
});

test('#1604 팝업 배경 효과는 backdrop 하나만 쓴다', () => {
  for (const file of sources('src')) {
    assert.doesNotMatch(read(file), /workspaceBackdrop|backdropFast/, file);
  }
});

test('#1604 blur 배경 class를 움직이는 틀에 붙이지 않고 독립 배경에만 붙인다', () => {
  for (const file of sources('src')) {
    // popup 전환을 가진 motion 요소 중 배경 class를 쓰는 것은 popup="backdrop"인 배경 자신뿐이다.
    for (const [tag] of read(file).matchAll(/<motion\.div[^<]*?soridraw-popup-backdrop[^<]*?(?<!=)>/gs)) {
      assert.match(tag, /popup="backdrop"|popup: 'backdrop'/, `${file}: ${tag.slice(0, 120)}`);
      assert.match(tag, /\/>$/, `${file}: 배경은 자식을 갖지 않는다`);
    }
  }
});

test('#1604 PopupLayer는 같은 gesture의 click에서만 닫고 배경을 따로 둔다', () => {
  const layer = read('src/lib/scaledMotion.tsx').split('export function PopupLayer')[1].split('\n}\n')[0];
  assert.match(layer, /onClick=/);
  assert.doesNotMatch(layer, /onPointerUp|onMouseDown|onTouchEnd/);
  assert.match(layer, /pressedInside\.current = event\.target !== event\.currentTarget/);
  assert.match(layer, /popup="backdrop"[^>]*pointer-events-none[^>]*\/>/);
});

test('#1604 배경 token은 Library 상세의 실제 값과 같다', () => {
  const css = read('src/index.css');
  assert.match(css, /--soridraw-popup-dim: rgba\(0, 0, 0, 0\.28\);\n  --soridraw-popup-blur: 2px;/);
  assert.match(css, /body:has\(> \.soridraw-studio-center-modal-host\) \{\n  --soridraw-popup-dim: rgba\(0, 0, 0, 0\.64\);/);
  assert.match(read('src/components/SunoTrackDetailModal.tsx'), /bg-black\/28 backdrop-blur-\[2px\]/);
  assert.match(read('src/components/studio/studioLayout.css'), /is-studio-center-overlay \.soridraw-detail-modal-backdrop \{\n  background: rgba\(0, 0, 0, 0\.64\) !important;/);
});
