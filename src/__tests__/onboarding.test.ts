import { beforeEach, describe, expect, it } from 'vitest';
import {
  countCompletedMilestones,
  loadOnboardingState,
  markMilestone,
  ONBOARDING_STORAGE_KEY,
  resetOnboardingState,
  saveOnboardingState,
} from '../store/onboarding';

describe('Onboarding State Store', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loads default onboarding state when storage is empty or corrupted', () => {
    const empty = loadOnboardingState();
    expect(empty.welcomeDismissed).toBe(false);
    expect(empty.tourCompleted).toBe(false);
    expect(countCompletedMilestones(empty)).toEqual({ done: 0, total: 5 });

    localStorage.setItem(ONBOARDING_STORAGE_KEY, '{bad-json');
    const recovered = loadOnboardingState();
    expect(recovered.welcomeDismissed).toBe(false);
  });

  it('persists milestones and supports reset', () => {
    let st = loadOnboardingState();
    st = markMilestone(st, 'editedTopic');
    st = markMilestone(st, 'triedView');
    saveOnboardingState({ ...st, welcomeDismissed: true, tourCompleted: true });

    const reloaded = loadOnboardingState();
    expect(reloaded.welcomeDismissed).toBe(true);
    expect(reloaded.tourCompleted).toBe(true);
    expect(countCompletedMilestones(reloaded)).toEqual({ done: 2, total: 5 });

    const reset = resetOnboardingState();
    expect(reset.welcomeDismissed).toBe(false);
    expect(reset.tourCompleted).toBe(false);
    expect(countCompletedMilestones(reset)).toEqual({ done: 0, total: 5 });
  });
});
