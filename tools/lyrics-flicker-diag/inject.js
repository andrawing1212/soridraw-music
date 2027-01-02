// #1603 진단 전용: 한 변수씩 켜고 끄는 전환기 + 자동 실행. 운영에 포함되지 않는다.
(function () {
  var KEYS = ['height', 'fade', 'clip', 'motion', 'press', 'overlay', 'tail'];
  var OWN = 'own'; // 후보: 가사 본문에 정상 카드(.soridraw-expand-content)와 같은 전용 레이어 부여
  // 켜 둘 변수 목록. 0~6 은 누적 복원, a~d 는 현행에서 하나만 제외.
  var V = {
    '6': ['현행(APP506 그대로)', KEYS],
    '0': ['전부 끔(무애니메이션)', []],
    '1': ['높이 전환만', ['height']],
    '2': ['+ 내용 opacity', ['height', 'fade']],
    '3': ['+ 바깥 overflow 클립', ['height', 'fade', 'clip']],
    '4': ['+ 바깥 motion 높이(auto↔px)', ['height', 'fade', 'clip', 'motion', 'tail']],
    '5': ['+ 버튼 눌림/색 전환', ['height', 'fade', 'clip', 'motion', 'tail', 'press']],
    'a': ['현행 - opacity', ['height', 'clip', 'motion', 'tail', 'press', 'overlay']],
    'b': ['현행 - 바깥 motion', ['height', 'fade', 'clip', 'press', 'overlay']],
    'c': ['현행 - overflow 클립', ['height', 'fade', 'motion', 'tail', 'press', 'overlay']],
    'd': ['현행 - 하단 설명창', ['height', 'fade', 'clip', 'motion', 'tail', 'press']],
    'g': ['현행 - 종료 후 소수점 꼬리 높이', ['height', 'fade', 'clip', 'motion', 'press', 'overlay']],
    'e': ['현행 + 본문 전용 레이어(정상 카드 방식)', KEYS.concat(OWN)],
    'f': ['e - 바깥 motion', ['height', 'fade', 'clip', 'press', 'overlay', OWN]]
  };
  var AUTO = ['6', '0', '1', '2', '4', 'a', 'b', 'd', 'g', '6r'];
  var ss = window.sessionStorage, root = document.documentElement;
  var q = new URLSearchParams(location.search).get('v');
  var step = ss.getItem('ld-auto'), cur = q || (step !== null ? AUTO[+step] : ss.getItem('ld-v')) || '6';
  var id = cur.charAt(0); if (!V[id]) id = '6';
  KEYS.concat(OWN).forEach(function (k) { root.dataset['ld' + k.charAt(0).toUpperCase() + k.slice(1)] = V[id][1].indexOf(k) >= 0 ? 'on' : 'off'; });

  var P = '[data-soridraw-direct-lyrics-collapse]', ROW = '[data-soridraw-lyric-style-row]';
  var css = [
    'html[data-ld-height=off][data-ld-fade=off] ' + P + '{transition:none !important}',
    'html[data-ld-height=on][data-ld-fade=off] ' + P + '{transition-property:max-height !important}',
    'html[data-ld-height=off][data-ld-fade=on] ' + P + '{transition-property:opacity !important}',
    'html[data-ld-clip=off] .soridraw-lyrics-content-shell{overflow:visible !important}',
    'html[data-ld-press=off] ' + ROW + ' > button{transition:none !important;scale:none !important;filter:none !important}',
    'html[data-ld-overlay=off] .soridraw-studio-description-overlay{display:none !important}',
    'html[data-ld-own=on] .soridraw-lyrics-content-shell{transform:translateZ(0)}',
    '#ld{position:fixed;left:6px;top:6px;z-index:2147483647;font:700 12px/1.35 sans-serif;color:#fff;background:#222;border:1px solid #888;border-radius:8px;padding:6px 8px;max-width:94vw}',
    '#ld button{font:700 13px sans-serif;color:#111;background:#ffd36a;border:0;border-radius:6px;padding:7px 9px;margin:3px 3px 0 0}',
    '#ld button.on{background:#7fe08a}'
  ].join('\n');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var scrolls = []; var native = window.scrollTo;
  window.scrollTo = function () { scrolls.push(Math.round(performance.now())); return native.apply(window, arguments); };
  window.__ld = { variant: id, scrolls: scrolls, variants: V };

  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var btn = function (i) { return document.querySelectorAll(ROW + ' > button')[i]; };
  function targets() {
    var r = document.querySelector(ROW);
    return { 제목: r.parentElement.querySelector('.soridraw-split-accent-label'), 기본: btn(0), 스토리: btn(1), 직접작사: btn(2), 안내문: document.querySelector('[data-soridraw-lyric-style-guide]') };
  }
  // 전환 구간 매 프레임: 최초 요소가 DOM에 그대로 살아 있는지, 계산 스타일·크기가 사라지는지 기록.
  async function record(i) {
    var before = targets(), t0 = performance.now(), n = 0, bad = [], maxGap = 0, last = t0, mark = scrolls.length;
    btn(i).click();
    while (performance.now() - t0 < 700) {
      await new Promise(requestAnimationFrame); n++;
      var now = performance.now(), after = targets(); maxGap = Math.max(maxGap, now - last); last = now;
      Object.keys(before).forEach(function (k) {
        var e = before[k], c = getComputedStyle(e), h = e.getBoundingClientRect().height;
        if (!e.isConnected || after[k] !== e || +c.opacity < 1 || c.visibility !== 'visible' || c.display === 'none' || h < 5) bad.push(k + '@' + Math.round(now - t0));
      });
    }
    return { 누름: i === 2 ? '펼침' : '접힘', 프레임: n, 최대간격ms: Math.round(maxGap), DOM이상: bad, scrollTo: scrolls.slice(mark).map(function (t) { return Math.round(t - t0); }) };
  }
  window.__ldRecord = record;

  async function run() {
    var box = document.createElement('div'); box.id = 'ld'; document.body.appendChild(box);
    var title = document.createElement('div'); box.appendChild(title);
    title.textContent = '[' + id + '] ' + V[id][0];
    if (step === null) {
      var add = function (label, fn, on) { var b = document.createElement('button'); b.textContent = label; if (on) b.className = 'on'; b.onclick = fn; box.appendChild(b); };
      add('자동 실행 시작', function () { ss.setItem('ld-log', '[]'); ss.setItem('ld-auto', '0'); location.replace('/studio'); });
      Object.keys(V).forEach(function (k) { add(k, function () { ss.setItem('ld-v', k); location.replace('/studio'); }, k === id); });
      var done = ss.getItem('ld-done');
      if (done) { var p = document.createElement('div'); p.textContent = '자동 실행 완료. 깜박임이 보인 [번호]만 알려 주세요.'; box.insertBefore(p, box.firstChild); ss.removeItem('ld-done'); }
      return;
    }
    for (var i = 0; i < 100 && !btn(2); i++) await wait(100);
    if (!btn(2)) { title.textContent += ' — 직접작사 버튼을 찾지 못함'; ss.removeItem('ld-auto'); return; }
    await wait(1800);
    btn(0).scrollIntoView({ block: 'center' }); await wait(900);
    var log = JSON.parse(ss.getItem('ld-log') || '[]');
    for (var n = 0; n < 6; n++) {
      var t = n % 2 ? 0 : 2;
      if (cur === '6r') { log.push(await record(t)); await wait(300); } else { btn(t).click(); await wait(1000); }
    }
    var next = +step + 1;
    ss.setItem('ld-log', JSON.stringify(log));
    if (next < AUTO.length) ss.setItem('ld-auto', String(next));
    else {
      ss.removeItem('ld-auto'); ss.setItem('ld-done', '1');
      try { await fetch('/__ld-log', { method: 'POST', body: JSON.stringify({ ua: navigator.userAgent, dpr: devicePixelRatio, w: innerWidth, h: innerHeight, log: log }) }); } catch (e) { /* 기록 실패는 화면 판정에 영향 없음 */ }
    }
    location.replace('/studio');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
