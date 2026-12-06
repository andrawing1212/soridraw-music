import assert from 'node:assert/strict';
// main port: the PREVIEW-only APP634/575/608/658 canary helpers are not ported.
// Only the general release-host gate for follow listeners remains.
import {mayListenToOwnerFollowHost797,mayListenToPublicFollowHost797} from '../src/lib/followReleaseHosts797';
assert(mayListenToOwnerFollowHost797('soridraw.com','owner'));
assert(mayListenToOwnerFollowHost797('preview.soridraw.com','owner'));
assert(mayListenToPublicFollowHost797('preview.soridraw.com'));
assert(mayListenToPublicFollowHost797('soridraw.com'));
assert(!mayListenToOwnerFollowHost797('soridraw.com','bad/owner'));
for(const h of ['test.soridraw.com','evil.soridraw.com','soridraw.com.evil','localhost','']){
 assert(!mayListenToPublicFollowHost797(h));assert(!mayListenToOwnerFollowHost797(h,'owner'));
}
console.log('APP797_RELEASE_HOSTS_ONLY_TEST_AND_OTHER_HOSTS_DENIED=PASS');
