// #1603 서비스 운영 정보 모델과 공통 푸터. 실행: npx tsx --test test/serviceInfo1603.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_SERVICE_INFO,
  buildServiceInfoPublicDoc,
  findServiceInfoProblems,
  hasUnconfirmedServiceInfo,
  parseServiceInfoPublicDoc,
  safeExternalUrl,
} from '../src/lib/serviceInfo.ts';
import ServiceFooter from '../src/components/footer/ServiceFooter.tsx';

// 모두 가짜 값이다. 실제 사업자 정보가 아니다.
const sample = {
  companyName: '테스트상호',
  representative: '테스트대표',
  businessNumber: '000-00-00000',
  mailOrderNumber: '제0000-테스트-0000호',
  address: '테스트시 테스트구 테스트로 1',
  phone: '000-0000-0000',
  email: 'test@example.com',
  hostingProvider: '테스트호스팅',
  businessVerifyUrl: 'https://example.com/verify',
  termsUrl: 'https://example.com/terms',
  privacyUrl: 'https://example.com/privacy',
  refundUrl: 'https://example.com/refund',
  copyright: '© 테스트',
};

const render = (props = {}) => renderToStaticMarkup(
  React.createElement(MemoryRouter, null, React.createElement(ServiceFooter, props)),
);

test('기본값에는 저작권 외의 사업자 정보가 없다', () => {
  const { copyright, ...rest } = DEFAULT_SERVICE_INFO;
  assert.match(copyright, /SORIDRAW/);
  assert.ok(Object.values(rest).every((value) => value === ''));
  assert.ok(hasUnconfirmedServiceInfo(DEFAULT_SERVICE_INFO));
});

test('링크는 http/https 절대 주소만 통과한다', () => {
  assert.equal(safeExternalUrl(' https://example.com/a '), 'https://example.com/a');
  assert.equal(safeExternalUrl('http://example.com'), 'http://example.com/');
  for (const bad of [
    'javascript:alert(1)', 'data:text/html,x', '//example.com', '/terms', 'https:/example.com',
    'https://user:pw@example.com', 'https://example.com/a?access_token=1', 'https://exa mple.com',
    'https://example.com\\@evil.test', `https://example.com/${'a'.repeat(600)}`, 5, null,
  ]) assert.equal(safeExternalUrl(bad), '', String(bad));
});

test('길이·보이지 않는 문자·비밀 값·주민등록번호는 게시를 막는다', () => {
  assert.deepEqual(findServiceInfoProblems(sample), []);
  assert.deepEqual(findServiceInfoProblems({}), []);
  for (const patch of [
    { companyName: '가'.repeat(101) },
    { address: 'a\u202eb' },
    { address: '한 줄\n두 줄' },
    { email: 'sk-abcdefghijklmnopqrstuvwx' },
    { representative: '900101-1234567' },
    { phone: 1234 },
    { termsUrl: 'javascript:alert(1)' },
  ]) {
    assert.equal(findServiceInfoProblems({ ...sample, ...patch }).length, 1, JSON.stringify(patch));
    assert.throws(() => buildServiceInfoPublicDoc({ ...sample, ...patch }, 1));
  }
});

test('공개본에는 정해 둔 필드만 남는다', () => {
  const published = buildServiceInfoPublicDoc({ ...sample, internalMemo: '비공개', ownerPhone: '1' }, 3);
  assert.deepEqual(Object.keys(published.info).sort(), Object.keys(DEFAULT_SERVICE_INFO).sort());
  assert.deepEqual(parseServiceInfoPublicDoc(JSON.stringify(published)), published);
  assert.equal(
    parseServiceInfoPublicDoc({ schema: 1, revision: 0, info: {} }).info.copyright,
    DEFAULT_SERVICE_INFO.copyright,
  );
});

test('형식이 다르거나 잘못된 값이 섞인 공개본은 통째로 버린다', () => {
  for (const bad of [
    null, '', '{', [], { schema: 2, revision: 1, info: sample }, { schema: 1, revision: -1, info: sample },
    { schema: 1, revision: 1.5, info: sample }, { schema: 1, revision: 1 },
    { schema: 1, revision: 1, info: { ...sample, privacyUrl: 'ftp://example.com' } },
  ]) assert.equal(parseServiceInfoPublicDoc(bad), null, JSON.stringify(bad));
});

test('미확정 full 푸터: 모든 항목을 확인 중으로 보이고 외부 링크·접기가 없다', () => {
  const html = render();
  for (const label of ['상호', '대표자', '사업자등록번호', '통신판매업 신고번호', '주소', '전화', '이메일', '호스팅 제공자',
    '사업자정보 확인', '이용약관', '개인정보처리방침', '결제 및 환불 정책']) assert.ok(html.includes(label), label);
  assert.equal(html.match(/<dd>확인 중<\/dd>/g).length, 8);
  assert.ok(html.includes('href="/support"'));
  assert.doesNotMatch(html, /target="_blank"|<details|<button|hidden=|fixed|sticky|animate|transition/);
  assert.doesNotMatch(html, /결제 가능|법적|준수/);
});

test('확정 full 푸터: 값과 안전한 새 창 링크를 보이고 안내 문구가 사라진다', () => {
  const html = render({ info: sample });
  assert.ok(html.includes('테스트상호') && html.includes('000-00-00000'));
  assert.equal(html.match(/target="_blank" rel="noopener noreferrer"/g).length, 4);
  assert.doesNotMatch(html, /확인 중/);
});

test('compact 는 정책·사업자정보 접근 경로만 두고 분할바 기준 클래스를 쓰지 않는다', () => {
  const html = render({ variant: 'compact', info: sample, businessInfoPath: '/support?section=business' });
  assert.ok(html.includes('href="/support?section=business"') && html.includes('사업자 정보'));
  assert.doesNotMatch(html, /soridraw-app-footer|<dl|000-00-00000/);
  assert.ok(render().includes('soridraw-app-footer'));
});
