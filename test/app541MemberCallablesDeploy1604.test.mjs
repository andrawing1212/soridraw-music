import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const at = path => new URL('../' + path, import.meta.url);
const candidate = readFileSync(at('.deploy/candidates/app541-member-callables.workflow.yml'), 'utf8').replace(/\r\n/g, '\n');

test('candidate stays unpinned; the activated trigger is mode=none', () => {
  assert.equal(readdirSync(at('.github/workflows')).includes('app541-member-callables.yml'), true);
  assert.match(readFileSync(at('.deploy/app541-member-callables.trigger'), 'utf8').replace(/\r\n/g, '\n'), /^mode=none\nsource_sha=[0-9a-f]{40}\nconfirm=\n$/);
  assert.match(candidate, /SOURCE_SHA: REPLACE_WITH_MERGED_MAIN_SHA\n/);
  assert.match(candidate, /\[\[ "\$SOURCE_SHA" =~ \^\[0-9a-f\]\{40\}\$ \]\]/);
});
test('exactly the two new callables can be deployed', () => {
  assert.match(candidate, /\n  TARGETS: syncAdminMemberAuthRecord setAdminMemberAgentClassification\n/);
  assert.equal((candidate.match(/gcloud functions deploy/g) || []).length, 1);
  assert.match(candidate, /for target in \$TARGETS; do\n\s+gcloud functions deploy "\$target"/);
  assert.doesNotMatch(candidate, /firebase deploy|firebase-tools|--only hosting|functions delete/);
});
