import test from 'node:test';
import assert from 'node:assert/strict';
import { kstDay, presetRange, previousRange, rangeDays, validUsageRange, sameRange, readCount, ratio, metricDelta, groupRows, demographicUnknownRate, measurementLabel } from '../src/lib/adminUsageMetrics.ts';
const m = value => ({state:'measured',value});
const missing = {state:'uncollected'};
const snapshot = (counts = {}, groups = {}) => ({range:{start:'2026-12-21',end:'2026-12-27'},counts,groups});
test('KST boundary does not use machine timezone', () => {
  assert.equal(kstDay(Date.parse('2026-12-26T14:59:59Z')), '2026-12-26');
  assert.equal(kstDay(Date.parse('2026-12-26T15:00:00Z')), '2026-12-27');
});
test('preset inclusive and previous equal-length, non-overlap', () => {
  const r = presetRange(7,'2027-01-03');
  assert.deepEqual(r,{start:'2026-12-28',end:'2027-01-03'});
  assert.deepEqual(previousRange(r),{start:'2026-12-21',end:'2026-12-27'});
  assert.equal(rangeDays(presetRange(90,'2027-01-03')),90);
  assert.equal(rangeDays(presetRange(1,'2027-01-03')),1);
});
test('calendar validation, leap day, future, reversal and range cap', () => {
  assert.equal(rangeDays({start:'2024-02-28',end:'2024-03-01'}),3);
  for (const r of [{start:'2026-02-30',end:'2026-03-03'},{start:'2027-01-04',end:'2027-01-03'},{start:'2026-01-01',end:'2026-12-31'},{start:'2027-01-03',end:'2027-01-04'}]) assert.equal(validUsageRange(r,'2027-01-03'),false);
  assert.equal(sameRange(presetRange(1,'2027-01-03'),presetRange(7,'2027-01-03')),false);
});
test('missing is not zero and invalid aggregate is unavailable', () => {
  assert.deepEqual(readCount(undefined,'signups'),missing);
  assert.deepEqual(readCount(snapshot({signups:m(0)}),'signups'),m(0));
  for(const n of [-1,NaN,Infinity,2.5]) assert.deepEqual(readCount(snapshot({signups:m(n)}),'signups'),{state:'unavailable'});
  assert.equal(measurementLabel(missing),'미수집');
  assert.equal(measurementLabel(m(0)),'0');
});
test('rates require explicit valid denominator', () => {
  assert.deepEqual(ratio(m(2),m(4),true),m(50));
  assert.deepEqual(ratio(m(120),m(3)),m(40));
  assert.deepEqual(ratio(m(0),m(5),true),m(0));
  assert.deepEqual(ratio(m(2),m(0),true),{state:'unavailable'});
  assert.deepEqual(ratio(m(6),m(5),true),{state:'unavailable'});
  assert.deepEqual(ratio(m(2),missing,true),missing);
  assert.deepEqual(ratio({state:'suppressed'},m(10),true),{state:'suppressed'});
});
test('comparison avoids zero base and unsupported values', () => {
  assert.equal(metricDelta(m(15),m(10)),50);
  assert.equal(metricDelta(m(0),m(10)),-100);
  assert.equal(metricDelta(m(2),m(0)),null);
  assert.equal(metricDelta(missing,m(2)),null);
});
test('all demographic rows hidden if small or incomplete, unknown included', () => {
  const g = {female:m(10),male:m(9),other:m(5),unknown:m(1)};
  assert.ok(groupRows(snapshot({}, {gender:g}),'gender').every(r=>r.value.state==='suppressed'));
  assert.ok(groupRows(snapshot({}, {gender:{...g,unknown:m(0),male:m(4)}}),'gender').every(r=>r.value.state==='suppressed'));
  assert.ok(groupRows(snapshot({}, {gender:{female:m(10)}}),'gender').every(r=>r.value.state==='suppressed'));
  assert.deepEqual(groupRows(snapshot({}, {gender:{...g,unknown:m(5)}}),'gender').map(r=>r.value.value),[10,9,5,5]);
  assert.ok(groupRows(undefined,'gender').every(r=>r.value.state==='uncollected'));
});
test('fixed aggregate group keys ignore raw labels or user identifiers', () => {
  const rows=groupRows(snapshot({}, {device:{desktop:m(9),unknown:m(0),'person@example.com':m(1)}}),'device');
  assert.deepEqual(rows.map(r=>r.key),['desktop','mobile','tablet','other','unknown']);
  assert.deepEqual(rows[1].value,missing);
});

test('unknown demographic ratio uses only complete, non-suppressed groups', () => {
  const g = {female:m(10),male:m(10),other:m(0),unknown:m(5)};
  assert.deepEqual(demographicUnknownRate(snapshot({}, {gender:g}),'gender'),m(20));
  assert.deepEqual(demographicUnknownRate(snapshot({}, {gender:{...g,unknown:m(1)}}),'gender'),{state:'suppressed'});
  assert.deepEqual(demographicUnknownRate(undefined,'gender'),missing);
});

test('uncollected demographics are not reported as suppressed small groups', () => {
  for (const [key, keys] of [['gender', ['female','male','other','unknown']], ['age', ['under18','18to24','25to34','35to44','45to54','55plus','unknown']]]) {
    for (const cells of [{}, Object.fromEntries(keys.map(k => [k, missing]))]) {
      const s = snapshot({}, {[key]:cells});
      assert.ok(groupRows(s,key).every(r => r.value.state === 'uncollected' && measurementLabel(r.value) === '미수집'));
      assert.deepEqual(demographicUnknownRate(s,key), missing);
    }
  }
  const unavailable = {state:'unavailable'};
  const broken = snapshot({}, {gender:{female:unavailable,male:unavailable,other:unavailable,unknown:unavailable}});
  assert.ok(groupRows(broken,'gender').every(r => r.value.state === 'unavailable'));
  assert.deepEqual(demographicUnknownRate(broken,'gender'), unavailable);
  for (const gender of [{female:m(1)}, {female:{state:'suppressed'}}]) {
    const s = snapshot({}, {gender});
    assert.ok(groupRows(s,'gender').every(r => measurementLabel(r.value) === '소수집단 비공개'));
    assert.deepEqual(demographicUnknownRate(s,'gender'), {state:'suppressed'});
  }
});
