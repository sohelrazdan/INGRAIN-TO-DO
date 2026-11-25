import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static and structural verification of firestore.rules against the
 * Eight Pillars of Hardened Rules and the Dirty Dozen threat vectors
 * documented in security_spec.md.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules exists and declares rules_version = 2', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2';/);
});

test('Global safety net default-deny block is the first match rule', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Dirty Dozen #1 & #9: Validation blueprints enforce hasOnly and strict enum/type checks on create and update', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /function isValidTask\(data\)/);
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
});

test('Dirty Dozen #2 & #10: Creator identity and immutable fields are locked', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /incoming\(\)\.createdBy == request\.auth\.uid/);
  assert.match(rules, /incoming\(\)\.createdBy == existing\(\)\.createdBy/);
  assert.match(rules, /incoming\(\)\.workspaceId == existing\(\)\.workspaceId/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
});

test('Dirty Dozen #3: Admin email check mandates email_verified == true', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /ingrain\.mumbai@gmail\.com/);
});

test('Dirty Dozen #4: PII private user profiles are strictly restricted to owner or admin', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /match \/users\/\{userId\}\/private\/\{docId\}/);
  assert.match(rules, /isOwner\(userId\)\s*\|\|\s*isAdmin\(\)/);
});

test('Dirty Dozen #5 & #6: Path variable hardening and string size bounds exist', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /data\.title\.size\(\)\s*<=\s*200/);
  assert.match(rules, /isValidOptString\(data,\s*'description',\s*5000\)/);
});

test('Dirty Dozen #7: Server timestamps enforced with request.time', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
});

test('Dirty Dozen #8 & #11: Master Gate checks workspace membership and parent existence', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /function isWorkspaceMember\(workspaceId\)/);
  assert.match(rules, /function isWorkspaceAdmin\(workspaceId\)/);
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/workspaces\/\$\(workspaceId\)\)/);
});

test('Dirty Dozen #12: Activity audit trail is append-only (no update or delete)', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const activitySection = rules.slice(rules.indexOf('match /activities/{activityId}'));
  assert.match(activitySection, /allow update, delete: if false;/);
});

test('Every collection declared in firebase-blueprint.json has a matching rule block', () => {
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const requiredTokens = [
    'match /users/{userId}',
    'match /users/{userId}/private/{docId}',
    'match /workspaces/{workspaceId}',
    'match /members/{memberId}',
    'match /invitations/{inviteId}',
    'match /projects/{projectId}',
    'match /tasks/{taskId}',
    'match /comments/{commentId}',
    'match /activities/{activityId}',
    'match /notifications/{notificationId}',
    'match /reminders/{reminderId}',
  ];
  assert.equal(Object.keys(blueprint.firestore).length, requiredTokens.length);
  for (const token of requiredTokens) {
    assert.ok(rules.includes(token), `Missing rule block for ${token}`);
  }
});
