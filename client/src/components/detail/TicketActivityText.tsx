import React from 'react';
import { STATUS_OPTIONS, SCOPE_OPTIONS, PRIORITY_OPTIONS, PillOption } from '../PillSelect';

function Mini({ options, value }: { options: PillOption[]; value: string }) {
  const o = options.find((x) => x.value === value);
  return (
    <span className="inline-flex items-center gap-1 rounded bg-gray-100 px-1.5 py-px align-middle text-[11px] font-medium text-gray-700">
      <span className={`h-1.5 w-1.5 rounded-full ${o?.dot ?? 'bg-gray-400'}`} />
      {o?.label ?? value}
    </span>
  );
}

// Turns a ticket_activity row into a ClickUp-style sentence (the author is
// prepended by the feed, so these start with a verb). The log stores readable
// text like `Status changed from "pending" to "in_progress"`, so we pull the
// values back out of it; anything unrecognised falls back to the raw detail.
export function describeActivity(action: string, detail: string | null): React.ReactNode {
  const d = detail ?? '';
  switch (action) {
    case 'status_changed': {
      const m = d.match(/from "([^"]+)" to "([^"]+)"/);
      if (m) {
        return (
          <>
            changed status from <Mini options={STATUS_OPTIONS} value={m[1]} /> to <Mini options={STATUS_OPTIONS} value={m[2]} />
          </>
        );
      }
      break;
    }
    case 'priority_changed': {
      const m = d.match(/to "([^"]+)"/);
      if (m) return <>set priority to <Mini options={PRIORITY_OPTIONS} value={m[1]} /></>;
      break;
    }
    case 'scope_updated': {
      const m = d.match(/to "([^"]+)"/);
      if (m) return <>set scope to <Mini options={SCOPE_OPTIONS} value={m[1]} /></>;
      break;
    }
    case 'note_added':
      return 'updated the notes shown to the client';
    case 'ticket_created':
      return 'submitted this ticket';
    case 'attachment_uploaded': {
      const m = d.match(/^(\d+) file/);
      return m ? `added ${m[1]} ${m[1] === '1' ? 'file' : 'files'}` : d || 'added a file';
    }
    case 'attachment_deleted': {
      const m = d.match(/^File "(.+)" removed$/);
      return m ? `removed file “${m[1]}”` : d || 'removed a file';
    }
  }
  return d || action.replace(/_/g, ' ');
}
