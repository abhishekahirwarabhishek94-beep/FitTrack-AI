import { ChallengeDefinition } from '../types/fittrack';

export const COMMUNITY_CHALLENGES: ChallengeDefinition[] = [
  {
    id: '10k-steps-daily',
    title: '10k Steps Daily',
    category: 'Cardio',
    summary: 'Build daily aerobic movement by hitting 10,000 steps across 14 days.',
    dailyTargetLabel: '10,000 steps / day',
    durationDays: 14,
    targetCount: 14,
    unitLabel: 'days',
    autoTrackSource: 'steps',
  },
  {
    id: '30-day-plank',
    title: '30-Day Plank Challenge',
    category: 'Core',
    summary: 'Strengthen trunk stability with a progressive daily forearm plank hold.',
    dailyTargetLabel: 'Daily forearm plank hold',
    durationDays: 30,
    targetCount: 30,
    unitLabel: 'days',
  },
  {
    id: 'hydration-streak-14',
    title: '14-Day Hydration Streak',
    category: 'Hydration',
    summary: 'Meet your custom daily water intake target consistently for two weeks.',
    dailyTargetLabel: 'Hit daily hydration goal',
    durationDays: 14,
    targetCount: 14,
    unitLabel: 'days',
    autoTrackSource: 'hydration',
  },
  {
    id: 'strength-12-sessions',
    title: '12 Strength Sessions',
    category: 'Strength',
    summary: 'Complete 12 logged resistance training sessions within a 30-day block.',
    dailyTargetLabel: '12 completed workouts',
    durationDays: 30,
    targetCount: 12,
    unitLabel: 'sessions',
    autoTrackSource: 'workouts',
  },
  {
    id: 'mobility-reset-21',
    title: '21-Day Mobility Reset',
    category: 'Mobility',
    summary: 'Dedicate 10 minutes each day to hip, thoracic, and shoulder mobility.',
    dailyTargetLabel: '10 min mobility daily',
    durationDays: 21,
    targetCount: 21,
    unitLabel: 'days',
    autoTrackSource: 'mobility',
  },
  {
    id: 'protein-consistency-14',
    title: '14-Day Protein Target',
    category: 'Nutrition',
    summary: 'Reach your daily protein target to support muscle recovery and retention.',
    dailyTargetLabel: 'Hit daily protein goal',
    durationDays: 14,
    targetCount: 14,
    unitLabel: 'days',
    autoTrackSource: 'protein',
  },
];

export function getChallengeById(challengeId: string): ChallengeDefinition | undefined {
  return COMMUNITY_CHALLENGES.find((c) => c.id === challengeId);
}
