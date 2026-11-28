import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasFeatureAccess,
  isSubscriptionCurrentlyActive,
} from './subscriptionLogic';
import { VerifiedSubscriptionStatus } from '../types/fittrack';

const now = Date.parse('2026-11-27T12:00:00.000Z');

test('unverified client-only premium flags are rejected', () => {
  const spoofed: VerifiedSubscriptionStatus = {
    active: true,
    planId: 'pro_annual',
    expiresAtIso: '2027-11-27T12:00:00.000Z',
    verifiedByServer: false,
    verificationSource: 'none',
  };
  assert.equal(isSubscriptionCurrentlyActive(spoofed, now), false);
  assert.equal(hasFeatureAccess('advanced_analytics', spoofed, now), false);
});

test('expired subscriptions revoke pro features but never lock basic fitness data', () => {
  const expired: VerifiedSubscriptionStatus = {
    active: true,
    planId: 'pro_monthly',
    expiresAtIso: '2026-11-20T00:00:00.000Z',
    verifiedByServer: true,
    verificationSource: 'server_sandbox',
  };

  assert.equal(isSubscriptionCurrentlyActive(expired, now), false);
  assert.equal(hasFeatureAccess('custom_ai_plans', expired, now), false);
  assert.equal(hasFeatureAccess('workout_logging', expired, now), true);
  assert.equal(hasFeatureAccess('basic_nutrition', expired, now), true);
  assert.equal(hasFeatureAccess('hydration_tracking', expired, now), true);
  assert.equal(hasFeatureAccess('basic_progress_charts', expired, now), true);
});

test('active server-verified subscription unlocks premium features', () => {
  const active: VerifiedSubscriptionStatus = {
    active: true,
    planId: 'pro_annual',
    expiresAtIso: '2027-11-27T12:00:00.000Z',
    verifiedByServer: true,
    verificationSource: 'server_sandbox',
  };

  assert.equal(isSubscriptionCurrentlyActive(active, now), true);
  assert.equal(hasFeatureAccess('advanced_analytics', active, now), true);
  assert.equal(hasFeatureAccess('detailed_reports', active, now), true);
  assert.equal(hasFeatureAccess('extended_ai_history', active, now), true);
});
