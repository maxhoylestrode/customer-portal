// Sales pipeline: leads (prospects) moving through stages until won or lost.
//
// Permissions: every internal role can VIEW every lead. Admin and staff can
// edit any lead. Sales users can only edit, delete, log activity on and
// convert leads they created themselves.
import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../config/prisma';
import { AppError } from '../middleware/errorHandler';
import { sendPushToUser } from '../services/pushService';
import { formatDateGB } from '../constants/tasks';
import {
  LEAD_STAGES,
  OPEN_STAGES,
  LEAD_SOURCES,
  LEAD_SERVICES,
  LOST_REASONS,
  MANUAL_ACTIVITY_TYPES,
  STAGE_LABELS,
  LOST_REASON_LABELS,
  isClosedStage,
} from '../constants/pipeline';

type AuthUser = { userId: number; role: string };

// ── Includes ────────────────────────────────────────────────────────────────

const userSelect = { select: { id: true, name: true } } as const;

const listInclude = {
  owner: userSelect,
  createdBy: userSelect,
  convertedClient: userSelect,
} satisfies Prisma.LeadInclude;

const detailInclude = {
  ...listInclude,
  activities: {
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { user: userSelect },
  },
} satisfies Prisma.LeadInclude;

// ── Helpers ─────────────────────────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000;

export function canEditLead(user: AuthUser, lead: { createdById: number | null }): boolean {
  if (user.role === 'admin' || user.role === 'staff') return true;
  return lead.createdById === user.userId;
}

// Adds `canEdit` so the front end doesn't have to duplicate the rule
function withPerms<T extends { createdById: number | null }>(user: AuthUser, lead: T) {
  return { ...lead, canEdit: canEditLead(user, lead) };
}

function idParam(value: string, what = 'id'): number {
  const n = parseInt(value, 10);
  if (!Number.isInteger(n)) throw new AppError(`Invalid ${what}`, 400);
  return n;
}

function pick<T extends readonly string[]>(value: unknown, allowed: T, field: string): T[number] | undefined {
  if (value === undefined) return undefined;
  if (!allowed.includes(value as string)) throw new AppError(`Invalid ${field}`, 400);
  return value as T[number];
}

// undefined → leave alone; null/'' → clear; otherwise trimmed text
function optText(value: unknown, field: string, max = 255): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') throw new AppError(`Invalid ${field}`, 400);
  const v = value.trim();
  if (v.length > max) throw new AppError(`${field} is too long`, 400);
  return v || null;
}

function cleanBusinessName(value: unknown): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v) throw new AppError('Business name is required', 400);
  if (v.length > 255) throw new AppError('Business name is too long', 400);
  return v;
}

function optEmail(value: unknown): string | null | undefined {
  const v = optText(value, 'Email');
  if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new AppError('Invalid email address', 400);
  return v;
}

// Money comes in and goes out as whole pence. Max £10m, which is plenty.
function optPence(value: unknown, field: string): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 1_000_000_000) throw new AppError(`Invalid ${field}`, 400);
  return n;
}

function parseDate(value: unknown, field: string): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) throw new AppError(`Invalid ${field}`, 400);
  return d;
}

function parseServices(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new AppError('services must be a list', 400);
  const list = Array.from(new Set(value.map(String)));
  if (list.some((s) => !(LEAD_SERVICES as readonly string[]).includes(s))) throw new AppError('Invalid service', 400);
  return list;
}

// Owners can be any active internal account (admin, staff or sales)
async function validateOwner(value: unknown): Promise<number | null | undefined> {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const id = parseInt(String(value), 10);
  if (!Number.isInteger(id)) throw new AppError('Invalid owner', 400);
  const ok = await prisma.user.count({
    where: { id, role: { in: ['admin', 'staff', 'sales'] }, isActive: true },
  });
  if (!ok) throw new AppError('Invalid owner', 400);
  return id;
}

// Dates are stored as UTC midnight; the server runs in UTC (CapRover).
function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

const dayKey = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

async function loadForEdit(user: AuthUser, id: number) {
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) throw new AppError('Lead not found', 404);
  if (!canEditLead(user, lead)) {
    throw new AppError('You can only edit leads you created', 403);
  }
  return lead;
}

function notifyNewOwner(ownerId: number | null | undefined, actorId: number, lead: { id: number; businessName: string }) {
  if (!ownerId || ownerId === actorId) return;
  sendPushToUser(ownerId, {
    title: 'New lead assigned to you',
    body: lead.businessName,
    url: `/staff/pipeline/${lead.id}`,
  }).catch(() => {});
}

// ── Read ────────────────────────────────────────────────────────────────────

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const { stage, ownerId, mine, source, service, q, overdue, due, includeClosed } = req.query;
    const and: Prisma.LeadWhereInput[] = [];

    if (stage) {
      const stages = String(stage).split(',').map((s) => s.trim()).filter(Boolean);
      and.push({ stage: { in: stages } });
    } else if (includeClosed !== '1') {
      and.push({ stage: { in: [...OPEN_STAGES] } });
    }
    if (ownerId) and.push({ ownerId: idParam(String(ownerId), 'ownerId') });
    if (mine === '1') and.push({ ownerId: req.user!.userId });
    if (source) and.push({ source: String(source) });
    if (service) and.push({ services: { has: String(service) } });
    if (q) {
      const term = String(q).trim();
      and.push({
        OR: [
          { businessName: { contains: term, mode: 'insensitive' } },
          { contactName: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
        ],
      });
    }
    if (overdue === '1') {
      and.push({ nextActionDate: { lt: startOfToday() } }, { stage: { in: [...OPEN_STAGES] } });
    }
    // due=1: overdue or due today (where a reminder push lands you)
    if (due === '1') {
      and.push({ nextActionDate: { lt: new Date(startOfToday().getTime() + DAY) } }, { stage: { in: [...OPEN_STAGES] } });
    }

    const leads = await prisma.lead.findMany({
      where: and.length ? { AND: and } : {},
      include: listInclude,
      orderBy: [{ nextActionDate: { sort: 'asc', nulls: 'last' } }, { updatedAt: 'desc' }],
    });

    res.json(leads.map((l) => withPerms(req.user!, l)));
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const lead = await prisma.lead.findUnique({ where: { id: idParam(req.params.id) }, include: detailInclude });
    if (!lead) return res.status(404).json({ error: 'Lead not found' });
    res.json(withPerms(req.user!, lead));
  } catch (err) {
    next(err);
  }
}

// GET /api/leads/summary — the numbers strip at the top of the pipeline.
// Optional ownerId / mine=1 narrows it to one person.
export async function summary(req: Request, res: Response, next: NextFunction) {
  try {
    const { ownerId, mine } = req.query;
    const scope: Prisma.LeadWhereInput = {};
    if (mine === '1') scope.ownerId = req.user!.userId;
    else if (ownerId) scope.ownerId = idParam(String(ownerId), 'ownerId');

    const today = startOfToday();
    const tomorrow = new Date(today.getTime() + DAY);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const ninetyDaysAgo = new Date(today.getTime() - 90 * DAY);
    const open: Prisma.LeadWhereInput = { ...scope, stage: { in: [...OPEN_STAGES] } };
    const sums = { valueOneOff: true, valueMonthly: true, valueAnnual: true } as const;

    const [openAgg, wonMonthAgg, won90, lost90, overdue, dueToday, noNextAction] = await Promise.all([
      prisma.lead.aggregate({ where: open, _count: true, _sum: sums }),
      prisma.lead.aggregate({ where: { ...scope, stage: 'won', closedAt: { gte: monthStart } }, _count: true, _sum: sums }),
      prisma.lead.count({ where: { ...scope, stage: 'won', closedAt: { gte: ninetyDaysAgo } } }),
      prisma.lead.count({ where: { ...scope, stage: 'lost', closedAt: { gte: ninetyDaysAgo } } }),
      prisma.lead.count({ where: { ...open, nextActionDate: { lt: today } } }),
      prisma.lead.count({ where: { ...open, nextActionDate: { gte: today, lt: tomorrow } } }),
      prisma.lead.count({ where: { ...open, nextActionDate: null } }),
    ]);

    const values = (s: { valueOneOff: number | null; valueMonthly: number | null; valueAnnual: number | null }) => ({
      oneOff: s.valueOneOff ?? 0,
      monthly: s.valueMonthly ?? 0,
      annual: s.valueAnnual ?? 0,
    });

    res.json({
      open: { count: openAgg._count, ...values(openAgg._sum) },
      wonThisMonth: { count: wonMonthAgg._count, ...values(wonMonthAgg._sum) },
      // null when nothing has closed in the window, so the UI can say "no data"
      winRate90d: won90 + lost90 > 0 ? Math.round((won90 / (won90 + lost90)) * 100) : null,
      closed90d: { won: won90, lost: lost90 },
      followUps: { overdue, dueToday, noNextAction },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/leads/follow-ups — open leads with a next action due within a
// week (or overdue). Defaults to the current user's leads; all=1 for everyone.
export async function followUps(req: Request, res: Response, next: NextFunction) {
  try {
    const today = startOfToday();
    const weekAhead = new Date(today.getTime() + 8 * DAY); // exclusive, so day 7 is included
    const where: Prisma.LeadWhereInput = {
      stage: { in: [...OPEN_STAGES] },
      nextActionDate: { lt: weekAhead },
    };
    if (req.query.all !== '1') where.ownerId = req.user!.userId;

    const leads = await prisma.lead.findMany({
      where,
      select: {
        id: true,
        businessName: true,
        contactName: true,
        stage: true,
        nextAction: true,
        nextActionDate: true,
        owner: userSelect,
      },
      orderBy: [{ nextActionDate: 'asc' }, { id: 'asc' }],
      take: 50,
    });
    res.json(leads);
  } catch (err) {
    next(err);
  }
}

// ── Create ──────────────────────────────────────────────────────────────────

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const body = req.body;

    const businessName = cleanBusinessName(body.businessName);
    const stage = pick(body.stage, OPEN_STAGES, 'stage') ?? 'target';
    const source = pick(body.source, LEAD_SOURCES, 'source') ?? 'other';
    const services = parseServices(body.services) ?? [];

    // Sales users always own what they create; admin/staff can pick anyone
    let ownerId: number | null;
    if (user.role === 'sales') ownerId = user.userId;
    else {
      const chosen = await validateOwner(body.ownerId);
      ownerId = chosen === undefined ? user.userId : chosen;
    }

    const lead = await prisma.lead.create({
      data: {
        businessName,
        contactName: optText(body.contactName, 'Contact name') ?? null,
        email: optEmail(body.email) ?? null,
        phone: optText(body.phone, 'Phone', 50) ?? null,
        website: optText(body.website, 'Website') ?? null,
        source,
        services,
        stage,
        valueOneOff: optPence(body.valueOneOff, 'one-off value') ?? null,
        valueMonthly: optPence(body.valueMonthly, 'monthly value') ?? null,
        valueAnnual: optPence(body.valueAnnual, 'annual value') ?? null,
        nextAction: optText(body.nextAction, 'Next action', 500) ?? null,
        nextActionDate: parseDate(body.nextActionDate, 'next action date') ?? null,
        notes: optText(body.notes, 'Notes', 10_000) ?? null,
        ownerId,
        createdById: user.userId,
        activities: { create: { userId: user.userId, type: 'created', body: `added this lead as ${STAGE_LABELS[stage]}` } },
      },
      include: detailInclude,
    });

    notifyNewOwner(ownerId, user.userId, lead);
    res.status(201).json(withPerms(user, lead));
  } catch (err) {
    next(err);
  }
}

// ── Update ──────────────────────────────────────────────────────────────────

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const id = idParam(req.params.id);
    const body = req.body;
    const existing = await loadForEdit(user, id);

    const data: Prisma.LeadUncheckedUpdateInput = {};
    const log: { type: string; body: string }[] = [];

    if (body.businessName !== undefined) data.businessName = cleanBusinessName(body.businessName);
    const contactName = optText(body.contactName, 'Contact name');
    if (contactName !== undefined) data.contactName = contactName;
    const phone = optText(body.phone, 'Phone', 50);
    if (phone !== undefined) data.phone = phone;
    const website = optText(body.website, 'Website');
    if (website !== undefined) data.website = website;
    const nextAction = optText(body.nextAction, 'Next action', 500);
    if (nextAction !== undefined) data.nextAction = nextAction;
    const notes = optText(body.notes, 'Notes', 10_000);
    if (notes !== undefined) data.notes = notes;
    const email = optEmail(body.email);
    if (email !== undefined) data.email = email;

    const source = pick(body.source, LEAD_SOURCES, 'source');
    if (source !== undefined) data.source = source;
    const services = parseServices(body.services);
    if (services !== undefined) data.services = services;

    for (const [key, label] of [
      ['valueOneOff', 'one-off value'],
      ['valueMonthly', 'monthly value'],
      ['valueAnnual', 'annual value'],
    ] as const) {
      const v = optPence(body[key], label);
      if (v !== undefined) data[key] = v;
    }

    const nextActionDate = parseDate(body.nextActionDate, 'next action date');
    if (nextActionDate !== undefined) {
      data.nextActionDate = nextActionDate;
      if (dayKey(nextActionDate) !== dayKey(existing.nextActionDate)) {
        log.push({
          type: 'next_action_set',
          body: nextActionDate ? `set the next follow-up for ${formatDateGB(nextActionDate)}` : 'cleared the next follow-up',
        });
      }
    }

    // Owner: admin/staff only
    let newOwnerId: number | null | undefined;
    if (body.ownerId !== undefined && user.role !== 'sales') {
      newOwnerId = await validateOwner(body.ownerId);
      if (newOwnerId !== undefined && newOwnerId !== existing.ownerId) {
        data.ownerId = newOwnerId;
        if (newOwnerId) {
          const owner = await prisma.user.findUnique({ where: { id: newOwnerId }, select: { name: true } });
          log.push({ type: 'owner_changed', body: `assigned this lead to ${owner?.name ?? 'someone'}` });
        } else {
          log.push({ type: 'owner_changed', body: 'removed the owner' });
        }
      } else {
        newOwnerId = undefined;
      }
    }

    // Stage (and the closed/lost side effects)
    const stage = pick(body.stage, LEAD_STAGES, 'stage');
    const lostReasonIn = body.lostReason === undefined ? undefined : pick(body.lostReason, LOST_REASONS, 'lost reason');
    if (stage !== undefined && stage !== existing.stage) {
      if (existing.convertedClientId) {
        throw new AppError('This lead has already been converted to a client, so its stage is locked', 400);
      }
      data.stage = stage;
      data.stageChangedAt = new Date();
      data.closedAt = isClosedStage(stage) ? new Date() : null;

      let line = `moved this from ${STAGE_LABELS[existing.stage] ?? existing.stage} to ${STAGE_LABELS[stage]}`;
      if (stage === 'lost') {
        const reason = lostReasonIn ?? existing.lostReason;
        if (!reason) throw new AppError('Pick a reason when marking a lead as lost', 400);
        data.lostReason = reason;
        line += ` (${LOST_REASON_LABELS[reason]})`;
      } else {
        data.lostReason = null;
      }
      log.push({ type: 'stage_changed', body: line });
    } else if (lostReasonIn !== undefined && existing.stage === 'lost') {
      data.lostReason = lostReasonIn;
    }

    const lead = await prisma.$transaction(async (tx) => {
      await tx.lead.update({ where: { id }, data });
      if (log.length) {
        await tx.leadActivity.createMany({ data: log.map((l) => ({ leadId: id, userId: user.userId, ...l })) });
      }
      return tx.lead.findUniqueOrThrow({ where: { id }, include: detailInclude });
    });

    notifyNewOwner(newOwnerId, user.userId, lead);
    res.json(withPerms(user, lead));
  } catch (err: any) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Lead not found' });
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const id = idParam(req.params.id);
    await loadForEdit(req.user!, id);
    await prisma.lead.delete({ where: { id } });
    res.json({ message: 'Lead deleted' });
  } catch (err: any) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Lead not found' });
    next(err);
  }
}

// ── Activity (calls, emails, meetings, notes) ───────────────────────────────

// POST /api/leads/:id/activities  { type, body, nextAction?, nextActionDate? }
// Logging a call is usually when you decide the next step, so the next action
// can be set in the same request.
export async function addActivity(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const id = idParam(req.params.id);
    const existing = await loadForEdit(user, id);

    const type = pick(req.body.type, MANUAL_ACTIVITY_TYPES, 'activity type');
    if (!type) throw new AppError('Choose what kind of activity this is', 400);
    const text = typeof req.body.body === 'string' ? req.body.body.trim() : '';
    if (!text) throw new AppError('Write something before saving', 400);
    if (text.length > 5000) throw new AppError('That is too long (max 5,000 characters)', 400);

    const nextAction = optText(req.body.nextAction, 'Next action', 500);
    const nextActionDate = parseDate(req.body.nextActionDate, 'next action date');
    const leadData: Prisma.LeadUpdateInput = {};
    if (nextAction !== undefined) leadData.nextAction = nextAction;
    if (nextActionDate !== undefined) leadData.nextActionDate = nextActionDate;

    const lead = await prisma.$transaction(async (tx) => {
      await tx.leadActivity.create({ data: { leadId: id, userId: user.userId, type, body: text } });
      if (
        nextActionDate !== undefined &&
        dayKey(nextActionDate) !== dayKey(existing.nextActionDate)
      ) {
        await tx.leadActivity.create({
          data: {
            leadId: id,
            userId: user.userId,
            type: 'next_action_set',
            body: nextActionDate ? `set the next follow-up for ${formatDateGB(nextActionDate)}` : 'cleared the next follow-up',
          },
        });
      }
      // Always bump updatedAt so "last touched" reflects the activity
      await tx.lead.update({ where: { id }, data: { ...leadData, updatedAt: new Date() } });
      return tx.lead.findUniqueOrThrow({ where: { id }, include: detailInclude });
    });

    res.status(201).json(withPerms(user, lead));
  } catch (err) {
    next(err);
  }
}

export async function removeActivity(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const id = idParam(req.params.id);
    const activityId = idParam(req.params.activityId, 'activity id');
    await loadForEdit(user, id);

    const activity = await prisma.leadActivity.findFirst({ where: { id: activityId, leadId: id } });
    if (!activity) throw new AppError('Activity not found', 404);
    if (!(MANUAL_ACTIVITY_TYPES as readonly string[]).includes(activity.type)) {
      throw new AppError('Automatic history entries cannot be deleted', 400);
    }
    if (user.role === 'sales' && activity.userId !== user.userId) {
      throw new AppError('You can only delete your own entries', 403);
    }
    await prisma.leadActivity.delete({ where: { id: activityId } });
    res.json({ message: 'Deleted' });
  } catch (err) {
    next(err);
  }
}

// ── Convert to client ───────────────────────────────────────────────────────

// POST /api/leads/:id/convert  { createTask?, taskName?, taskType? }
// Creates a Client from the lead, marks the lead Won and links the two.
// Optionally creates the first task (not for sales, who can't see tasks).
export async function convert(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const id = idParam(req.params.id);
    const lead = await loadForEdit(user, id);

    if (lead.convertedClientId) throw new AppError('This lead is already a client', 409);
    if (lead.stage === 'lost') throw new AppError('Move the lead out of Lost before converting it', 400);

    const createTask = req.body.createTask === true && user.role !== 'sales';
    let taskName = '';
    let taskType = 'other';
    if (createTask) {
      taskName = typeof req.body.taskName === 'string' ? req.body.taskName.trim() : '';
      if (!taskName) throw new AppError('Give the first task a name', 400);
      if (taskName.length > 255) throw new AppError('Task name is too long', 400);
      taskType = pick(req.body.taskType, LEAD_SERVICES, 'task type') ?? 'other';
    }

    // Commission tracking: a sales owner (or a sales user converting) becomes the client's sales person
    let salesPersonId: number | null = null;
    if (lead.ownerId) {
      const owner = await prisma.user.findUnique({ where: { id: lead.ownerId }, select: { role: true } });
      if (owner?.role === 'sales') salesPersonId = lead.ownerId;
    }
    if (!salesPersonId && user.role === 'sales') salesPersonId = user.userId;

    const noteParts = [
      lead.website ? `Website: ${lead.website}` : null,
      lead.notes ? lead.notes : null,
    ].filter(Boolean);

    const result = await prisma.$transaction(async (tx) => {
      const client = await tx.client.create({
        data: {
          name: lead.contactName || lead.businessName,
          company: lead.contactName ? lead.businessName : null,
          email: lead.email,
          phone: lead.phone,
          notes: noteParts.length ? noteParts.join('\n\n') : null,
          salesPersonId,
        },
        select: { id: true, name: true },
      });

      const wasWon = lead.stage === 'won';
      await tx.lead.update({
        where: { id },
        data: {
          convertedClientId: client.id,
          stage: 'won',
          lostReason: null,
          ...(wasWon ? {} : { stageChangedAt: new Date(), closedAt: new Date() }),
        },
      });

      const log = [];
      if (!wasWon) {
        log.push({ type: 'stage_changed', body: `moved this from ${STAGE_LABELS[lead.stage]} to Won` });
      }
      log.push({ type: 'converted', body: `converted this lead into the client "${client.name}"` });
      await tx.leadActivity.createMany({ data: log.map((l) => ({ leadId: id, userId: user.userId, ...l })) });

      let taskId: number | null = null;
      if (createTask) {
        const task = await tx.project.create({
          data: {
            clientId: client.id,
            name: taskName,
            taskType,
            createdById: user.userId,
            updates: { create: { userId: user.userId, type: 'created', body: 'created this task from a won lead' } },
          },
          select: { id: true },
        });
        taskId = task.id;
      }

      const updated = await tx.lead.findUniqueOrThrow({ where: { id }, include: detailInclude });
      return { lead: updated, clientId: client.id, taskId };
    });

    res.status(201).json({ ...result, lead: withPerms(user, result.lead) });
  } catch (err: any) {
    // Two people converting at the same moment trips the unique link
    if (err.code === 'P2002') return res.status(409).json({ error: 'This lead is already a client' });
    next(err);
  }
}
