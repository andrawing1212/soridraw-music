import test from 'node:test';
import assert from 'node:assert/strict';
import { startSession, currentSession, stopSession, revokePublicTrack, revokeNoteDocuments } from '../src/components/explore/sunoSession.ts';

const note = { source: 'note', uid: 'owner', id: 'song', selected: 'a', title: 'A', detail: true };
const track = { source: 'explore', uid: 'owner', id: 'song', selected: 'b', title: 'B', trigger: {} };

test('previous close and public revocation cannot remove the replacement Note session', () => {
  startSession(track);
  startSession(note);
  stopSession(track);
  revokePublicTrack(track.id);
  revokeNoteDocuments('other', [note.id]);
  revokeNoteDocuments('owner', ['other']);
  assert.equal(currentSession(), note);
  revokeNoteDocuments('owner', [note.id]);
  assert.equal(currentSession(), null);
});

test('public revocation is scoped to the active track after replacement', () => {
  startSession(track);
  const replacement = { ...track };
  startSession(replacement);
  stopSession(track);
  revokeNoteDocuments(note.uid, [note.id]);
  revokePublicTrack('other');
  assert.equal(currentSession(), replacement);
  revokePublicTrack(track.id);
  assert.equal(currentSession(), null);
});
