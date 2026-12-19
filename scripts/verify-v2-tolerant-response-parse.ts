import { parseV2SongResponseText } from '../src/services/generation/v2/songEngineV2';

function assert(c: unknown, m: string): asserts c { if (!c) throw new Error(m); }

const base = { title: '밤', koreanTitle: '밤', englishTitle: 'Night', productionPrompt: '[Genre] x', lyrics: { korean: '[Verse 1]\n가', english: '' } };
const json = JSON.stringify(base);

// 정상 응답: 기존 JSON.parse와 동일(바이트 동일)
assert(JSON.stringify(parseV2SongResponseText(json)) === JSON.stringify(JSON.parse(json)), '정상 응답 동일성');
assert(JSON.stringify(parseV2SongResponseText('')) === '{}', '빈 응답은 기존처럼 {}');
assert(JSON.stringify(parseV2SongResponseText(undefined)) === '{}', 'undefined 응답은 기존처럼 {}');

// 코드펜스 / 앞뒤 잡문
assert(parseV2SongResponseText('```json\n' + json + '\n```').title === '밤', '코드펜스');
assert(parseV2SongResponseText('네, 결과입니다.\n' + json + '\n이상입니다 {끝}').title === '밤', '앞뒤 잡문');
assert(parseV2SongResponseText('﻿```JSON\n' + json + '```').title === '밤', 'BOM+대문자 펜스');

// 문자열 안의 중괄호·이스케이프
const tricky = { ...base, lyrics: { korean: '[Verse 1]\n{괄호} "따옴표" \\', english: '' } };
assert(parseV2SongResponseText('잡문 {x\n' + JSON.stringify(tricky) + ' 끝').lyrics.korean === tricky.lyrics.korean, '문자열 내 중괄호');

// 키 누락(title 없음)·빈 english: 파싱은 통과(후속 단계가 koreanTitle 보강/빈 english 허용)
const noTitle = parseV2SongResponseText('```json\n{"koreanTitle":"밤","productionPrompt":"p","lyrics":{"korean":"a"}}\n```');
assert(noTitle.koreanTitle === '밤' && noTitle.lyrics.english === undefined, '키 누락 허용');

// lyrics 문자열 보강
assert(parseV2SongResponseText(JSON.stringify({ title: 'a', lyrics: '[Verse 1]\n가' })).lyrics.korean === '[Verse 1]\n가', 'lyrics 문자열');

// 복구 불가: 기존과 같은 실패 메시지
for (const bad of ['not json', '```json\n{"title": "a",\n```', '{"title":']) {
  let msg = '';
  try { parseV2SongResponseText(bad); } catch (e: any) { msg = e.message; }
  assert(msg.startsWith('Gemini v2 응답 형식 분석에 실패했습니다. (JSON parse 오류:'), '복구 불가 실패: ' + bad);
}
console.log('verify-v2-tolerant-response-parse: PASS');
