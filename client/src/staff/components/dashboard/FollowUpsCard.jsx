import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../../api';
import SectionCard from './SectionCard';
import DueDate from '../tasks/DueDate';
import { stageOf } from '../../constants/pipeline';
import { dueState } from '../../constants/tasks';

// Shared with the attention panel (same query key, fetched once)
export function useLeadFollowUps() {
  return useQuery({
    queryKey: ['lead-follow-ups'],
    queryFn: () => api.get('/leads/follow-ups').then((r) => r.data),
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });
}

export function followUpCounts(list) {
  const counts = { overdue: 0, today: 0 };
  for (const l of Array.isArray(list) ? list : []) {
    const s = dueState(l.nextActionDate);
    if (s === 'overdue') counts.overdue += 1;
    else if (s === 'today') counts.today += 1;
  }
  return counts;
}

// "My sales follow-ups": your open leads with a next step due in the next
// week, or overdue. Hidden entirely when there's nothing, so people who never
// touch sales don't get an empty box.
export default function FollowUpsCard() {
  const { data } = useLeadFollowUps();

  if (!Array.isArray(data) || data.length === 0) return null;

  return (
    <SectionCard title="My sales follow-ups" count={data.length} linkTo="/staff/pipeline?mine=1" linkLabel="Pipeline">
      <ul className="-mx-2 divide-y divide-gray-50">
        {data.slice(0, 8).map((l) => {
          const stage = stageOf(l.stage);
          return (
            <li key={l.id}>
              <Link to={`/staff/pipeline/${l.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-gray-50">
                <span className={`h-2 w-2 shrink-0 rounded-full ${stage.dot}`} title={stage.label} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-800">{l.businessName}</p>
                  <p className="truncate text-xs text-gray-500">{l.nextAction || 'Follow up'}</p>
                </div>
                <DueDate date={l.nextActionDate} className="shrink-0" />
              </Link>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
