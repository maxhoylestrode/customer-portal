import { useNavigate } from 'react-router-dom';
import { CalendarClock, Lock, Trophy } from 'lucide-react';
import DueDate from '../tasks/DueDate';
import { Avatar } from '../tasks/AssigneeAvatars';
import { isClosed, lostReasonLabel, serviceLabel, valueLine } from '../../constants/pipeline';

// One card on the pipeline board. Drag it to another column to change stage
// (only if you're allowed to edit it, and it hasn't been converted yet).
export default function LeadCard({ lead, onDragStart, onDragEnd, dragging }) {
  const navigate = useNavigate();
  const draggable = lead.canEdit && !lead.convertedClientId;
  const closed = isClosed(lead.stage);
  const value = valueLine(lead);

  return (
    <div
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', String(lead.id));
        e.dataTransfer.effectAllowed = 'move';
        onDragStart?.(lead);
      }}
      onDragEnd={onDragEnd}
      onClick={() => navigate(`/staff/pipeline/${lead.id}`)}
      className={`rounded-lg border border-gray-200 bg-white p-3 shadow-sm transition hover:border-brand-300 hover:shadow ${
        draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } ${dragging ? 'opacity-40' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-medium text-brand-700">{lead.businessName}</p>
        {!lead.canEdit && <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-300" title="View only" />}
        {lead.convertedClientId && <Trophy className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" title="Converted to client" />}
      </div>
      {lead.contactName && <p className="mt-0.5 truncate text-xs text-gray-500">{lead.contactName}</p>}

      {lead.services?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {lead.services.map((s) => (
            <span key={s} className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600">
              {serviceLabel(s)}
            </span>
          ))}
        </div>
      )}

      {value && <p className="mt-2 text-xs font-semibold text-gray-800">{value}</p>}

      {lead.stage === 'lost' && lead.lostReason && (
        <p className="mt-2 text-xs text-red-600">Lost: {lostReasonLabel(lead.lostReason)}</p>
      )}

      <div className="mt-2 flex items-center justify-between gap-2">
        {!closed ? (
          lead.nextActionDate ? (
            <span className="flex min-w-0 items-center gap-1" title={lead.nextAction || ''}>
              <CalendarClock className="h-3.5 w-3.5 shrink-0 text-gray-400" />
              <DueDate date={lead.nextActionDate} />
            </span>
          ) : (
            <span className="text-xs text-amber-600">No next step</span>
          )
        ) : (
          <span />
        )}
        {lead.owner ? <Avatar user={lead.owner} size="h-6 w-6 text-[11px]" ring={false} /> : null}
      </div>
    </div>
  );
}
