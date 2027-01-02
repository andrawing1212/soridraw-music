import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const at = path => new URL('../' + path, import.meta.url);
const candidate = readFileSync(at('.deploy/candidates/app541-member-callables.workflow.yml'), 'utf8').replace(/\r\n/g, '\n');

test('candidate cannot run: outside workflows, no trigger, source not pinned', () => {
  assert.equal(readdirSync(at('.github/workflows')).some(name => name.includes('app541')), false);
  assert.equal(existsSync(at('.deploy/app541-member-callables.trigger')), false);
  assert.match(candidate, /SOURCE_SHA: REPLACE_WITH_MERGED_MAIN_SHA\n/);
  assert.match(candidate, /\[\[ "\$SOURCE_SHA" =~ \^\[0-9a-f\]\{40\}\$ \]\]/);
});
test('exactly the two new callables can be deployed', () => {
  assert.match(candidate, /\n  TARGETS: syncAdminMemberAuthRecord setAdminMemberAgentClassification\n/);
  assert.equal((candidate.match(/gcloud functions deploy/g) || []).length, 1);
  assert.match(candidate, /for target in \$TARGETS; do\n\s+gcloud functions deploy "\$target"/);
  assert.doesNotMatch(candidate, /firebase deploy|firebase-tools|--only hosting|functions delete/);
});
