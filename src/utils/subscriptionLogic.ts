import { SubscriptionPlanId, VerifiedSubscriptionStatus } from '../types/fittrack';

export type FeatureKey =
  | 'workout_logging'
  | 'exercise_library'
  | 'basic_nutrition'
  | 'hydration_tracking'
  | 'basic_progress_charts'
  | 'advanced_ai_coach'
  | 'custom_ai_plans'
  | 'advanced_analytics'
  | 'extended_ai_history'
  | 'detailed_reports';

export const FREE_FEATURES: ReadonlySet<FeatureKey> = new Set([
  'workout_logging',
  'exercise_library',
  'basic_nutrition',
  'hydration_tracking',
  'basic_progress_charts',
]);

export const FREE_AI_HISTORY_LIMIT = 10;

export function isSubscriptionCurrentlyActive(
  status: VerifiedSubscriptionStatus | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!status || !status.verifiedByServer || !status.active) return false;
  if (status.planId === 'free') return false;
  if (!status.expiresAtIso) return false;
  const expiryMs = Date.parse(status.expiresAtIso);
  if (!Number.isFinite(expiryMs)) return false;
  return expiryMs > nowMs;
}

/**
 * Evaluates whether a feature is accessible.
 * Core fitness logging and user data access are NEVER locked out even when expired.
 */
export function hasFeatureAccess(
  feature: FeatureKey,
  status: VerifiedSubscriptionStatus | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (FREE_FEATURES.has(feature)) {
    return true;
  }
  return isSubscriptionCurrentlyActive(status, nowMs);
}

export function getPlanDisplayPrice(planId: SubscriptionPlanId): {
  label: string;
  priceText: string;
  cadence: string;
} {
  switch (planId) {
    case 'pro_monthly':
      return { label: 'FitTrack Pro Monthly', priceText: '$9.99', cadence: 'per month' };
    case 'pro_annual':
      return { label: 'FitTrack Pro Annual', priceText: '$79.99', cadence: 'per year (save 33%)' };
    default:
      return { label: 'FitTrack Free', priceText: '$0', cadence: 'forever' };
  }
}
