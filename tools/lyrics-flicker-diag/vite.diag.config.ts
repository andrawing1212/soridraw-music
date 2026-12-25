// 진단 전용 빌드(#1603 모바일 직접작사 부분 깜박임). 운영 빌드(vite.config.ts)·src 는 변경하지 않는다.
// 1) App.tsx 의 바깥 셸 motion 높이 제어와 종료 높이 측정 두 곳만 빌드 시 치환해 켜고 끌 수 있게 한다.
// 2) index.html 에 외부 통신 차단 CSP와 변수 전환 스크립트를 넣는다(Firestore/Auth/Worker 요청 0).
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import base from '../../vite.config';

const here = path.resolve(__dirname);
const SHELL_ANIMATE = "animate={naturalResponsiveHeight ? undefined : { height: directAnimating ? 'auto' : contentHeight }}";

const SETTLE_MEASURE = 'const settledHeight = contentRef.current?.scrollHeight || 0;';

const diag = (): Plugin => ({
  name: 'lyrics-flicker-diag',
  enforce: 'pre',
  transform(code, id) {
    if (!id.replace(/\\/g, '/').endsWith('/src/App.tsx')) return null;
    if (code.split(SHELL_ANIMATE).length !== 2) throw new Error('진단 치환 대상(가사 셸 animate)을 정확히 1곳 찾지 못했습니다.');
    if (code.split(SETTLE_MEASURE).length !== 2) throw new Error('진단 치환 대상(종료 높이 측정)을 정확히 1곳 찾지 못했습니다.');
    return code.replace(
      SETTLE_MEASURE,
      "const settledHeight = (document.documentElement.dataset.ldTail === 'off' ? contentRef.current?.getBoundingClientRect().height : contentRef.current?.scrollHeight) || 0;",
    ).replace(
      SHELL_ANIMATE,
      SHELL_ANIMATE.replace('naturalResponsiveHeight ?', "(naturalResponsiveHeight || document.documentElement.dataset.ldMotion === 'off') ?"),
    );
  },
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(
      '<head>',
      `<head>\n<meta http-equiv="Content-Security-Policy" content="script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src 'none'">\n<script>${fs.readFileSync(path.join(here, 'inject.js'), 'utf8')}</script>`,
    ),
  },
});

export default mergeConfig(base, defineConfig({ plugins: [diag()], build: { outDir: path.join(here, 'dist'), emptyOutDir: true } }));
