// Sales pipeline values. Keep in step with client/src/staff/constants/pipeline.js.

export const LEAD_STAGES = ['target', 'contacted', 'proposal', 'negotiating', 'won', 'lost'] as const;
export const OPEN_STAGES = ['target', 'contacted', 'proposal', 'negotiating'] as const;
export const CLOSED_STAGES = ['won', 'lost'] as const;

export const LEAD_SOURCES = ['referral', 'cold_outreach', 'website', 'linkedin', 'networking', 'other'] as const;

// Same list as task types, so a won lead's first task can reuse it
export const LEAD_SERVICES = ['website', 'maintenance', 'hosting', 'seo', 'design', 'other'] as const;

export const LOST_REASONS = ['price', 'timing', 'competitor', 'no_response', 'not_a_fit', 'other'] as const;

// Activity a person logs by hand. Others (created, stage_changed, ...) are automatic.
export const MANUAL_ACTIVITY_TYPES = ['call', 'email', 'meeting', 'note'] as const;

export type LeadStage = typeof LEAD_STAGES[number];

export const STAGE_LABELS: Record<string, string> = {
  target: 'Target',
  contacted: 'Contacted',
  proposal: 'Proposal sent',
  negotiating: 'Negotiating',
  won: 'Won',
  lost: 'Lost',
};

export const LOST_REASON_LABELS: Record<string, string> = {
  price: 'Price',
  timing: 'Bad timing',
  competitor: 'Went with a competitor',
  no_response: 'No response',
  not_a_fit: 'Not a good fit',
  other: 'Other',
};

export const isClosedStage = (stage: string) => (CLOSED_STAGES as readonly string[]).includes(stage);
