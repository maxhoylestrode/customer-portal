// Push reminders for sales pipeline follow-ups.
//
// Every few minutes: find open leads whose next action date has arrived (or
// passed) and that haven't been reminded about that date yet, then send each
// owner one push summarising theirs. `reminderSentFor` records which date we
// reminded about, so moving the date re-arms the reminder and an overdue lead
// isn't nagged about on every tick.
//
// The claim is a conditional update, so even if two app instances ever run
// side by side, each lead/date is only sent once.
import prisma from '../config/prisma';
import { OPEN_STAGES } from '../constants/pipeline';
import { sendPushToUser } from './pushService';

const INTERVAL_MS = 15 * 60 * 1000;
// Don't buzz anyone's phone overnight (UK time)
const SEND_FROM_HOUR = 8;
const SEND_UNTIL_HOUR = 20;

function londonHour(now = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/London' }).format(now)
  );
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function sendDueLeadReminders(now = new Date()): Promise<number> {
  const hour = londonHour(now);
  if (hour < SEND_FROM_HOUR || hour >= SEND_UNTIL_HOUR) return 0;

  const tomorrow = new Date(startOfToday().getTime() + 24 * 60 * 60 * 1000);
  const due = await prisma.lead.findMany({
    where: {
      stage: { in: [...OPEN_STAGES] },
      ownerId: { not: null },
      nextActionDate: { lt: tomorrow },
    },
    select: { id: true, businessName: true, nextAction: true, nextActionDate: true, reminderSentFor: true, ownerId: true },
  });

  const claimed: typeof due = [];
  for (const lead of due) {
    if (lead.reminderSentFor && lead.reminderSentFor.getTime() === lead.nextActionDate!.getTime()) continue;
    const { count } = await prisma.lead.updateMany({
      where: {
        id: lead.id,
        nextActionDate: lead.nextActionDate,
        OR: [{ reminderSentFor: null }, { reminderSentFor: { not: lead.nextActionDate! } }],
      },
      data: { reminderSentFor: lead.nextActionDate },
    });
    if (count === 1) claimed.push(lead);
  }

  const byOwner = new Map<number, typeof due>();
  for (const lead of claimed) {
    const list = byOwner.get(lead.ownerId!) ?? [];
    list.push(lead);
    byOwner.set(lead.ownerId!, list);
  }

  await Promise.all(
    Array.from(byOwner.entries()).map(([ownerId, leads]) => {
      if (leads.length === 1) {
        const [l] = leads;
        return sendPushToUser(ownerId, {
          title: `Follow up: ${l.businessName}`,
          body: l.nextAction || 'A sales follow-up is due',
          url: `/staff/pipeline/${l.id}`,
        });
      }
      return sendPushToUser(ownerId, {
        title: `${leads.length} sales follow-ups due`,
        body: leads.map((l) => l.businessName).slice(0, 4).join(', ') + (leads.length > 4 ? '…' : ''),
        url: '/staff/pipeline?due=1',
      });
    })
  );

  return claimed.length;
}

export function startLeadReminders(): void {
  if (process.env.LEAD_REMINDERS === 'off') return;
  const tick = () => {
    sendDueLeadReminders().catch((err) => console.error('Lead reminder run failed:', err));
  };
  // First run shortly after boot, then on the interval. unref() so this never
  // holds the process open on shutdown.
  setTimeout(tick, 60 * 1000).unref();
  setInterval(tick, INTERVAL_MS).unref();
}
