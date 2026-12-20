// APP465: Gemini API Key 팝업 삭제 예정 상태 mock 검사. 실제 서버/계정 호출 없음.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyTrashClick, canSubmitApiKey, isSameAccount, resolveSaveAction, shouldShowTrash } from '../src/lib/apiKeyDeletionDraft.ts';

// mock 팝업 + 서버(호출 횟수만 기록)
function makeModal({ registered, uid = 'u1', failServer = false }) {
  const server = { save: 0, del: 0, registered, fail: failServer };
  const m = { input: '', pendingDelete: false, loading: false, open: true, uid, server, currentUid: uid };
  m.typing = (v) => { m.input = v; };
  m.trash = () => { const r = applyTrashClick({ registered: server.registered }); m.input = ''; m.pendingDelete = r.pendingDelete; };
  m.close = () => { m.open = false; m.input = ''; m.pendingDelete = false; };
  m.save = async (switchAccountDuringRequest = false) => {
    const state = { inputValue: m.input, registered: server.registered, pendingDelete: m.pendingDelete, isLoading: m.loading };
    if (!canSubmitApiKey(state)) return 'blocked';
    const action = resolveSaveAction(state);
    m.loading = true;
    const startUid = m.uid;
    if (action === 'save') server.save++; else server.del++;
    if (switchAccountDuringRequest) m.currentUid = 'u2';
    const ok = !server.fail;
    m.loading = false;
    if (!isSameAccount(startUid, m.currentUid)) return 'ignored-account-switch';
    if (ok) { server.registered = action === 'save'; m.input = ''; m.pendingDelete = false; m.open = false; return 'ok'; }
    return 'failed';
  };
  return m;
}

// 1) 휴지통 클릭만으로 서버 호출 0, 등록 상태 불변
let m = makeModal({ registered: true });
m.trash();
assert.equal(m.server.del, 0); assert.equal(m.server.save, 0); assert.equal(m.server.registered, true); assert.equal(m.pendingDelete, true);

// 2) 취소/닫기 → 호출 0, 삭제 예정 폐기
m.close();
assert.equal(m.server.del + m.server.save, 0); assert.equal(m.pendingDelete, false); assert.equal(m.server.registered, true);

// 3) 명시 저장 → 삭제 1회
m = makeModal({ registered: true }); m.trash();
assert.equal(await m.save(), 'ok'); assert.equal(m.server.del, 1); assert.equal(m.server.save, 0); assert.equal(m.server.registered, false);

// 4) 삭제 예정 후 새 키 입력 → 교체(저장 1, 삭제 0)
m = makeModal({ registered: true }); m.trash(); m.typing('AIzaNewKey123');
assert.equal(await m.save(), 'ok'); assert.equal(m.server.save, 1); assert.equal(m.server.del, 0); assert.equal(m.server.registered, true);

// 5) 새 키 저장(삭제 예정 없음) → 저장 1
m = makeModal({ registered: false }); m.typing('AIzaKey');
assert.equal(await m.save(), 'ok'); assert.equal(m.server.save, 1); assert.equal(m.server.del, 0);

// 6) 빈 입력만으로 자동 삭제 금지, 변경 없으면 저장 disabled
m = makeModal({ registered: true });
assert.equal(await m.save(), 'blocked'); assert.equal(m.server.del + m.server.save, 0);
m.typing('   ');
assert.equal(await m.save(), 'blocked');
assert.equal(canSubmitApiKey({ inputValue: '', registered: true, pendingDelete: false, isLoading: false }), false);

// 7) 마스킹 값은 저장 금지
m = makeModal({ registered: true }); m.typing('••••••••••••••••••••••abc123');
assert.equal(await m.save(), 'blocked'); assert.equal(m.server.save, 0);

// 8) 저장 실패 시 기존 키·draft 보호
m = makeModal({ registered: true, failServer: true }); m.typing('AIzaNew');
assert.equal(await m.save(), 'failed'); assert.equal(m.server.registered, true); assert.equal(m.input, 'AIzaNew');
m = makeModal({ registered: true, failServer: true }); m.trash();
assert.equal(await m.save(), 'failed'); assert.equal(m.server.registered, true); assert.equal(m.pendingDelete, true);

// 9) 중복 요청 차단
assert.equal(canSubmitApiKey({ inputValue: 'k', registered: true, pendingDelete: false, isLoading: true }), false);

// 10) 계정 전환 시 응답 무시
m = makeModal({ registered: true }); m.typing('AIzaNew');
assert.equal(await m.save(true), 'ignored-account-switch');
assert.equal(isSameAccount('u1', 'u2'), false); assert.equal(isSameAccount('u1', 'u1'), true); assert.equal(isSameAccount('', ''), false);

// 11) 휴지통 표시 조건
assert.equal(shouldShowTrash({ inputValue: '', registered: false, pendingDelete: false }), false);
assert.equal(shouldShowTrash({ inputValue: 'x', registered: false, pendingDelete: false }), true);
assert.equal(shouldShowTrash({ inputValue: '', registered: true, pendingDelete: false }), true);
assert.equal(shouldShowTrash({ inputValue: '', registered: true, pendingDelete: true }), false);

// 12) 실제 컴포넌트 배선: 휴지통은 로컬 핸들러만, 서버 삭제는 저장 핸들러 경로, 저장→취소 순서
const src = fs.readFileSync('src/components/SunoApiSettingsPanel.tsx', 'utf8');
assert.ok(!/onClick=\{onDelete\}/.test(src), '휴지통이 onDelete를 직접 호출하면 안 됨');
assert.match(src, /onClick=\{handleTrash\}/);
assert.match(src, /resolveSaveAction\(submitState\)/);
assert.ok(src.indexOf('저장하기') < src.indexOf('\n 취소\n'), '저장하기가 취소보다 왼쪽(앞)이어야 함');
console.log('verify-app465-api-key-deletion-draft: PASS');
