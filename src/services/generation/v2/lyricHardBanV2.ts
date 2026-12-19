import { findLyricHardBanViolations } from '../../../constants/lyricClicheGuard';

// 교정 요청 실패 시에만 사용한다. 조사와 문장 나머지를 유지할 수 있는 표현만 바꾼다.
function rephrase(line: string): string {
  return line
    .replace(/네온사인/g, '간판 불빛')
    .replace(/시계 초침/g, '작은 바늘')
    .replace(/\bneon sign(s?)\b/gi, 'shop light$1')
    .replace(/\bticking clock\b/gi, 'clock by the door');
}

export function recoverV2HardBanCard(source: string, params: unknown): string {
  const violations = findLyricHardBanViolations(source, params);
  if (!violations.length) return source;

  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  for (const index of new Set(violations.map(v => v.lineIndex))) {
    lines[index] = rephrase(lines[index]);
  }

  // 사용자 금지어, 띄어쓰기 변형 및 두 줄에 걸친 표현까지 기존 판정 기준으로 재검사한다.
  const unsafe = new Set(findLyricHardBanViolations(lines.join('\n'), params).map(v => v.lineIndex));
  if (!unsafe.size) return lines.join('\n');

  let section = -1;
  const sections = lines.map((line, index) => {
    if (/^\s*\[[^\]]+\]\s*$/.test(line)) section = index;
    return section;
  });
  const safe = lines.map((_, i) => i).filter(i =>
    i !== sections[i] && !unsafe.has(i) && /[\p{L}\p{N}]/u.test(lines[i]),
  );
  if (!safe.length) throw new Error('금지어 교정 후 보존할 수 있는 가사 줄이 없습니다. 다시 생성해 주세요.');

  // 같은 카드 안에서만, 같은 구간의 가까운 가사를 먼저 반복한다.
  for (const index of [...unsafe].sort((a, b) => a - b)) {
    const distance = (i: number) => Math.abs(i - index) + (sections[i] === sections[index] ? 0 : lines.length);
    const nearest = [...safe].sort((a, b) => distance(a) - distance(b)).find(i => {
      const around = [lines[index - 1], lines[i], unsafe.has(index + 1) ? '' : lines[index + 1]];
      return !findLyricHardBanViolations(around.join('\n'), params).some(v => v.lineIndex === 1);
    });
    if (nearest === undefined) throw new Error('금지어 교정 후 안전한 대체 가사가 없습니다. 다시 생성해 주세요.');
    lines[index] = lines[nearest];
  }
  return lines.join('\n');
}
