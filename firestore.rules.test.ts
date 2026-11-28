import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules starts with rules_version 2 and default-deny catch-all', () => {
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules enforces email_verified and owner isolation', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /request\.auth\.uid == userId/);
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.equal(paths.length, 12);
  for (const segment of [
    'users/{userId}',
    'workouts/{workoutId}',
    'routines/{routineId}',
    'customRoutines/{routineId}',
    'meals/{mealId}',
    'hydration/{entryId}',
    'habits/{dateKey}',
    'coachMessages/{messageId}',
    'challenges/{challengeId}',
    'gameSessions/{sessionId}',
    'savedPlaces/{spotId}',
    'coachUsage/{dateKey}',
  ]) {
    assert.ok(rules.includes(segment), `Missing match block for ${segment}`);
  }
});

test('firestore.rules blocks shadow fields (e.g. isPremium) and validates server timestamps', () => {
  assert.ok(!rules.includes('isPremium'), 'Client-writable rules must not allow isPremium');
  assert.match(rules, /keys\(\)\.hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
});

test('firestore.rules enforces parent existence and owner-scoped list queries', () => {
  assert.match(rules, /parentUserExists\(userId\)/);
  const listMatches = rules.match(/allow list: if [^;]+;/g) ?? [];
  assert.ok(listMatches.length >= 7);
  for (const clause of listMatches) {
    if (clause.includes('false')) continue;
    assert.ok(
      clause.includes('resource.data.userId == request.auth.uid'),
      `List rule must enforce owner query predicate: ${clause}`
    );
  }
});
