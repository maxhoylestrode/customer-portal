import { formatMoneyShort } from '../../constants/pipeline';

// Recurring part on its own line so the headline number never truncates
function recurring(t) {
  const parts = [];
  if (t.monthly) parts.push(`+ ${formatMoneyShort(t.monthly)}/mo`);
  if (t.annual) parts.push(`+ ${formatMoneyShort(t.annual)}/yr`);
  return parts.join(' ');
}

// The four numbers at the top of the pipeline. `onFollowUps` filters the
// board down to what's due.
export default function PipelineSummary({ summary, onFollowUps }) {
  if (!summary) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[92px] animate-pulse rounded-xl bg-gray-200/70" />
        ))}
      </div>
    );
  }

  const { open, wonThisMonth, winRate90d, closed90d, followUps } = summary;
  const due = followUps.overdue + followUps.dueToday;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile
        label="Open pipeline"
        value={formatMoneyShort(open.oneOff)}
        sub={recurring(open)}
        context={`${open.count} open lead${open.count === 1 ? '' : 's'}`}
      />
      <Tile
        label="Won this month"
        value={formatMoneyShort(wonThisMonth.oneOff)}
        sub={recurring(wonThisMonth)}
        context={`${wonThisMonth.count} deal${wonThisMonth.count === 1 ? '' : 's'}`}
        tone={wonThisMonth.count ? 'text-emerald-600' : undefined}
      />
      <Tile
        label="Win rate (90 days)"
        value={winRate90d === null ? '–' : `${winRate90d}%`}
        context={
          winRate90d === null ? 'Nothing closed yet' : `${closed90d.won} won, ${closed90d.lost} lost`
        }
      />
      <Tile
        label="Follow-ups due"
        value={String(due)}
        onClick={due ? onFollowUps : undefined}
        context={
          followUps.overdue
            ? `${followUps.overdue} overdue`
            : followUps.dueToday
              ? `${followUps.dueToday} due today`
              : followUps.noNextAction
              ? `${followUps.noNextAction} lead${followUps.noNextAction === 1 ? ' has' : 's have'} no next step`
              : 'All on track'
        }
        tone={followUps.overdue ? 'text-red-500' : followUps.dueToday || followUps.noNextAction ? 'text-amber-600' : undefined}
      />
    </div>
  );
}

function Tile({ label, value, sub, context, tone = 'text-gray-500', onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`card min-w-0 p-4 text-left ${onClick ? 'transition hover:border-brand-300 hover:shadow' : ''}`}
    >
      <p className="text-xs text-gray-500">{label}</p>
      <p className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-1.5">
        <span className="text-xl font-bold text-brand-700">{value}</span>
        {sub && <span className="text-xs font-medium text-gray-600">{sub}</span>}
      </p>
      <p className={`mt-0.5 truncate text-xs ${tone}`}>{context}</p>
    </Tag>
  );
}
