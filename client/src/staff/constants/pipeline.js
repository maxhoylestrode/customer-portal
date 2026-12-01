// Sales pipeline labels and colours. Keep in step with
// server/src/constants/pipeline.ts.

export const STAGES = [
  { value: 'target',      label: 'Target',        dot: 'bg-gray-400',    pill: 'bg-gray-100 text-gray-700',       hint: 'Want to work with, not contacted yet' },
  { value: 'contacted',   label: 'Contacted',     dot: 'bg-blue-500',    pill: 'bg-blue-100 text-blue-700',       hint: 'Reached out, talking' },
  { value: 'proposal',    label: 'Proposal sent', dot: 'bg-violet-500',  pill: 'bg-violet-100 text-violet-700',   hint: 'They have a price from us' },
  { value: 'negotiating', label: 'Negotiating',   dot: 'bg-amber-500',   pill: 'bg-amber-100 text-amber-700',     hint: 'Going back and forth on price or scope' },
  { value: 'won',         label: 'Won',           dot: 'bg-emerald-500', pill: 'bg-emerald-100 text-emerald-700', hint: 'Signed' },
  { value: 'lost',        label: 'Lost',          dot: 'bg-red-500',     pill: 'bg-red-100 text-red-700',         hint: 'Dead' },
];

export const OPEN_STAGES = ['target', 'contacted', 'proposal', 'negotiating'];
export const isClosed = (stage) => stage === 'won' || stage === 'lost';

export const SOURCES = [
  { value: 'referral',      label: 'Referral' },
  { value: 'cold_outreach', label: 'Cold outreach' },
  { value: 'website',       label: 'Website enquiry' },
  { value: 'linkedin',      label: 'LinkedIn' },
  { value: 'networking',    label: 'Networking' },
  { value: 'other',         label: 'Other' },
];

// Same values as task types, so a won lead's first task can reuse them
export const SERVICES = [
  { value: 'website',     label: 'Website' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'hosting',     label: 'Hosting' },
  { value: 'seo',         label: 'SEO' },
  { value: 'design',      label: 'Design' },
  { value: 'other',       label: 'Other' },
];

export const LOST_REASONS = [
  { value: 'price',       label: 'Price' },
  { value: 'timing',      label: 'Bad timing' },
  { value: 'competitor',  label: 'Went with a competitor' },
  { value: 'no_response', label: 'No response' },
  { value: 'not_a_fit',   label: 'Not a good fit' },
  { value: 'other',       label: 'Other' },
];

export const ACTIVITY_TYPES = [
  { value: 'call',    label: 'Call' },
  { value: 'email',   label: 'Email' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'note',    label: 'Note' },
];

const find = (list, v) => list.find((x) => x.value === v);
export const stageOf = (v) => find(STAGES, v) ?? STAGES[0];
export const sourceLabel = (v) => find(SOURCES, v)?.label ?? 'Other';
export const serviceLabel = (v) => find(SERVICES, v)?.label ?? v;
export const lostReasonLabel = (v) => find(LOST_REASONS, v)?.label ?? '';

// ── Money ───────────────────────────────────────────────────────────────────
// The API stores and returns whole pence; forms work in pounds.

export function formatMoney(pence) {
  if (pence == null) return '';
  const pounds = pence / 100;
  return pounds.toLocaleString('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: pence % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

// Compact form for column headers and tiles, e.g. £12.5k
export function formatMoneyShort(pence) {
  if (!pence) return '£0';
  const pounds = pence / 100;
  if (pounds >= 1_000_000) return `£${+(pounds / 1_000_000).toFixed(1)}m`;
  if (pounds >= 10_000) return `£${Math.round(pounds / 1000)}k`;
  if (pounds >= 1000) return `£${+(pounds / 1000).toFixed(1)}k`;
  return `£${Math.round(pounds)}`;
}

// '' → null; '1,500.50' → 150050; NaN → undefined (invalid)
export function poundsToPence(input) {
  const s = String(input ?? '').replace(/[£,\s]/g, '');
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n * 100);
}

export const penceToPounds = (pence) => (pence == null ? '' : String(pence / 100));

// "£1,500 + £50/mo + £600/yr", or '' when no value is set
export function valueLine(lead, short = false) {
  const fmt = short ? formatMoneyShort : formatMoney;
  const parts = [];
  if (lead.valueOneOff) parts.push(fmt(lead.valueOneOff));
  if (lead.valueMonthly) parts.push(`${fmt(lead.valueMonthly)}/mo`);
  if (lead.valueAnnual) parts.push(`${fmt(lead.valueAnnual)}/yr`);
  return parts.join(' + ');
}

// Sum a list of leads' values: { oneOff, monthly, annual }
export function sumValues(leads) {
  return leads.reduce(
    (acc, l) => ({
      oneOff: acc.oneOff + (l.valueOneOff || 0),
      monthly: acc.monthly + (l.valueMonthly || 0),
      annual: acc.annual + (l.valueAnnual || 0),
    }),
    { oneOff: 0, monthly: 0, annual: 0 }
  );
}

export function totalsLine(t) {
  const parts = [];
  if (t.oneOff) parts.push(formatMoneyShort(t.oneOff));
  if (t.monthly) parts.push(`${formatMoneyShort(t.monthly)}/mo`);
  if (t.annual) parts.push(`${formatMoneyShort(t.annual)}/yr`);
  return parts.join(' + ');
}
