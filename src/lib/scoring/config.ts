export const FIT_WEIGHTS = {
  industry: 25,
  size: 20,
  persona: 20,
  geography: 10,
  techStack: 10,
  referenceSimilarity: 15,
} as const;

export const INTENT_POINTS = {
  funding: 30,
  relevant_job_posting: 25,
  exec_hire: 20,
  tech_change: 15,
  competitor_churn_or_renewal: 25,
  press_mention: 10,
} as const;

export const MAX_COUNTED_JOB_POSTINGS = 2;
export const INTENT_HALF_LIFE_DAYS = 30;
export const COMPOSITE_WEIGHTS = { fit: 0.6, intent: 0.4 } as const;
export const TIER_THRESHOLDS = { A: 75, B: 50 } as const;
