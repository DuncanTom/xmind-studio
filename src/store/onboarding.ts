export interface OnboardingMilestones {
  editedTopic: boolean;
  addedSubtopic: boolean;
  triedStructure: boolean;
  triedView: boolean;
  openedExport: boolean;
}

export interface OnboardingState {
  welcomeDismissed: boolean;
  tourCompleted: boolean;
  checklistDismissed: boolean;
  milestones: OnboardingMilestones;
}

export const ONBOARDING_STORAGE_KEY = 'xmind-studio-onboarding-v1';

export const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  welcomeDismissed: false,
  tourCompleted: false,
  checklistDismissed: false,
  milestones: {
    editedTopic: false,
    addedSubtopic: false,
    triedStructure: false,
    triedView: false,
    openedExport: false,
  },
};

export function loadOnboardingState(): OnboardingState {
  try {
    const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ONBOARDING_STATE, milestones: { ...DEFAULT_ONBOARDING_STATE.milestones } };
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_ONBOARDING_STATE, milestones: { ...DEFAULT_ONBOARDING_STATE.milestones } };
    }
    const m = parsed.milestones ?? ({} as Partial<OnboardingMilestones>);
    return {
      welcomeDismissed: Boolean(parsed.welcomeDismissed),
      tourCompleted: Boolean(parsed.tourCompleted),
      checklistDismissed: Boolean(parsed.checklistDismissed),
      milestones: {
        editedTopic: Boolean(m.editedTopic),
        addedSubtopic: Boolean(m.addedSubtopic),
        triedStructure: Boolean(m.triedStructure),
        triedView: Boolean(m.triedView),
        openedExport: Boolean(m.openedExport),
      },
    };
  } catch {
    return { ...DEFAULT_ONBOARDING_STATE, milestones: { ...DEFAULT_ONBOARDING_STATE.milestones } };
  }
}

export function saveOnboardingState(state: OnboardingState): void {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function markMilestone(
  state: OnboardingState,
  key: keyof OnboardingMilestones,
): OnboardingState {
  if (state.milestones[key]) return state;
  const next: OnboardingState = {
    ...state,
    milestones: {
      ...state.milestones,
      [key]: true,
    },
  };
  saveOnboardingState(next);
  return next;
}

export function countCompletedMilestones(state: OnboardingState): { done: number; total: number } {
  const vals = Object.values(state.milestones);
  return { done: vals.filter(Boolean).length, total: vals.length };
}

export function resetOnboardingState(): OnboardingState {
  const fresh: OnboardingState = {
    ...DEFAULT_ONBOARDING_STATE,
    milestones: { ...DEFAULT_ONBOARDING_STATE.milestones },
  };
  saveOnboardingState(fresh);
  return fresh;
}
