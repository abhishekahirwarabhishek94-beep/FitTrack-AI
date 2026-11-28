import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCsvReport, buildJsonBackupPayload, escapeCsvCell } from './dataExport';
import { generateDemoDataset } from '../data/demoData';

test('escapeCsvCell handles quotes, commas, and spreadsheet formula prefixes safely', () => {
  assert.equal(escapeCsvCell('Plain Text'), 'Plain Text');
  assert.equal(escapeCsvCell('Dal, Roti & "Paneer"'), '"Dal, Roti & ""Paneer"""');
  assert.equal(escapeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(escapeCsvCell('-12.5'), '-12.5');
});

test('buildJsonBackupPayload and buildCsvReport export demo workouts and Indian meals accurately', () => {
  const demo = generateDemoDataset('demo_user', 'kg', new Date(2026, 10, 28, 12, 0, 0));
  assert.equal(demo.workouts.length, 5);
  assert.ok(demo.meals.length >= 12);
  assert.ok(demo.hydration.length >= 8);
  assert.ok(demo.challenges.length >= 2);
  assert.ok(demo.workouts.every((w) => w.isDemo === true));
  assert.ok(demo.meals.every((m) => m.isDemo === true));
  assert.ok(demo.hydration.every((h) => h.isDemo === true));
  assert.ok(demo.challenges.every((c) => c.isDemo === true));

  const backup = buildJsonBackupPayload({
    profile: null,
    workouts: demo.workouts,
    meals: demo.meals,
    hydration: demo.hydration,
    routines: [],
    challenges: demo.challenges,
    habitsByDate: {},
  });
  assert.equal(backup.app, 'FitTrack AI');
  assert.equal(backup.summary.workoutsCount, demo.workouts.length);
  assert.equal(backup.summary.mealsCount, demo.meals.length);
  assert.equal(
    backup.summary.demoRecordsCount,
    demo.workouts.length + demo.meals.length + demo.hydration.length + demo.challenges.length
  );

  const csv = buildCsvReport(demo.workouts, demo.meals, 'kg');
  assert.ok(csv.startsWith('\uFEFFDate,Record Type,Category'));
  assert.ok(csv.includes('Push Day (Chest & Shoulders)'));
  assert.ok(csv.includes('Poha with Peanuts'));
  assert.ok(csv.includes('Paneer'));
});
