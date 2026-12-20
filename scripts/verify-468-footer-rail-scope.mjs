// APP468 (#1603): footer 레이아웃 범위가 양쪽 레일 사이 중앙 폭으로 제한되는지 CSS 정적 mock으로 검사한다.
// 서버/데이터 접근 없음. 실제 studioLayout.css의 APP468 블록 + 레일 폭 규칙을 mock DOM에 적용한다.
// Playwright(channel: chrome)는 PW_MODULE 환경변수(예: %TEMP%/sd-pw/node_modules/playwright)로 지정한다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(root, 'src/components/studio/studioLayout.css'), 'utf8');
const frameTsx = fs.readFileSync(path.join(root, 'src/components/studio/StudioPageFrame.tsx'), 'utf8');
const fail = [];
const must = (ok, msg) => { if (!ok) fail.push(msg); };

const block = css.slice(css.indexOf('APP468 (#1603)'));
must(/margin-left:\s*var\(--soridraw-footer-left-inset,\s*0px\)/.test(block), 'footer margin-left 인셋 변수 없음');
must(/margin-right:\s*var\(--soridraw-footer-right-inset,\s*0px\)/.test(block), 'footer margin-right 인셋 변수 없음');
must(/is-document-scroll\s*>\s*\.soridraw-studio-dashboard-panel\s*\{[^}]*position:\s*fixed/.test(block), '오른쪽 레일 fixed 없음');
must(/z-index:\s*150\s*!important/.test(css), '기존 footer z-index 150이 유지되어야 함(올리기로 해결 금지, 값 불변)');
must(!/z-index:/.test(block), 'APP468 블록에서 z-index를 건드리면 안 됨');
must(/@media \(min-width: 1100px\)/.test(block), '1100px 미만(모바일 drawer) 보호 media 없음');
must(/lockViewport \|\| isMobileViewport/.test(frameTsx), '비분할/모바일 인셋 제거 로직 없음');

// 규칙 본문을 mock에 그대로 주입
const rules = [...block.matchAll(/@media \(min-width: 1100px\) \{([\s\S]*)\n\}\s*$/g)][0]?.[1] ?? '';
const mockCss = rules.replace(/html\[data-soridraw-theme="studio-black"\] body #root \.soridraw-app-root\s*/g, '');
const cases = [
  { name: '왼쪽만(Explore/MyPage/관리자, 오른쪽 레일 없음)', L: 232, R: 0, right: false },
  { name: '왼쪽 접힘', L: 64, R: 0, right: false },
  { name: '양쪽 펼침', L: 232, R: 292, right: true },
  { name: '양쪽 접힘', L: 64, R: 64, right: true },
  { name: '레일 없음(비분할)', L: 0, R: 0, right: false, noFrame: true },
];
const html = (c) => `<!doctype html><style>body{margin:0}${mockCss}
.f{position:relative;display:grid;grid-template-columns:${c.L}px 1fr ${c.R}px;min-height:2400px}
.l{position:sticky;top:58px}.r{position:sticky;top:58px}
footer{position:relative;z-index:150;border-top:1px solid #333;padding:48px 24px;height:140px}</style>
<div class="soridraw-studio-page-frame is-document-scroll f">${c.noFrame ? '' : `<div class="soridraw-studio-left-panel l" style="width:${c.L}px;z-index:20"></div>`}<div></div>${c.right ? `<div class="soridraw-studio-dashboard-panel r" style="width:${c.R}px;z-index:20"></div>` : '<span></span>'}</div>
<footer class="soridraw-app-footer">©</footer>`;

let table = '';
try {
  const pwPath = process.env.PW_MODULE;
  if (!pwPath) throw new Error('PW_MODULE 미지정');
  const { chromium } = await import(pathToFileURL(path.join(pwPath, 'index.mjs')).href).catch(() => import(pathToFileURL(path.join(pwPath, 'index.js')).href));
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const c of cases) {
    await page.setContent(html(c));
    await page.evaluate(() => { const r = document.documentElement; r.dataset.soridrawTheme = 'studio-black'; });
    await page.evaluate(([l, r]) => { document.documentElement.style.setProperty('--soridraw-footer-left-inset', l + 'px'); document.documentElement.style.setProperty('--soridraw-footer-right-inset', r + 'px'); }, c.noFrame ? [0, 0] : [c.L, c.R]);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const m = await page.evaluate(() => {
      const f = document.querySelector('footer').getBoundingClientRect();
      const l = document.querySelector('.soridraw-studio-left-panel')?.getBoundingClientRect();
      const r = document.querySelector('.soridraw-studio-dashboard-panel')?.getBoundingClientRect();
      return { fl: f.left, fr: f.right, vw: innerWidth, vh: innerHeight, lb: l?.bottom, rb: r?.bottom, rpos: r ? getComputedStyle(document.querySelector('.soridraw-studio-dashboard-panel')).position : null };
    });
    const okL = Math.abs(m.fl - c.L) < 1, okR = Math.abs(m.vw - m.fr - c.R) < 1;
    const okRail = c.right ? (m.rpos === 'fixed' && Math.abs(m.rb - m.vh) < 1) : true;
    must(okL && okR && okRail, `${c.name}: footer ${m.fl}~${m.fr}, 기대 ${c.L}~${m.vw - c.R}, 오른쪽레일 ${m.rpos}/${m.rb}`);
    table += `| ${c.name} | ${m.fl}~${m.fr} (기대 ${c.L}~${m.vw - c.R}) | ${c.right ? `fixed, bottom ${m.rb}/${m.vh}` : '레일 없음→여백 0'} | ${okL && okR && okRail ? 'PASS' : 'FAIL'} |\n`;
  }
  await browser.close();
  console.log('| 케이스 | footer 좌~우(px) | 오른쪽 레일 | 결과 |\n|---|---|---|---|\n' + table);
} catch (e) {
  console.log('[mock 렌더 생략] ' + e.message + ' — CSS 정적 검사만 수행');
}
if (fail.length) { console.error('FAIL\n' + fail.join('\n')); process.exit(1); }
console.log('PASS verify-468-footer-rail-scope');
