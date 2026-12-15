import { Request, Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AppError } from '../middleware/errorHandler';

// Activity actions a client is allowed to see in the ticket feed. Everything
// else (priority, scope, notes, attachments, creation) is admin-only.
const CLIENT_VISIBLE_ACTIONS = ['status_changed'];

// One chronological feed per ticket: chat messages interleaved with the change
// log (status/priority/scope/notes/attachments) that ticket_activity records.
// Admins see everything; clients only see messages and status changes.
export async function getFeed(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, role } = req.user!;
    const ticketId = parseInt(req.params.id);
    if (!Number.isInteger(ticketId)) throw new AppError('Ticket not found', 404);

    const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, select: { userId: true } });
    if (!ticket) throw new AppError('Ticket not found', 404);
    if (role === 'client' && ticket.userId !== userId) throw new AppError('Not authorised', 403);

    const [messages, activity] = await Promise.all([
      prisma.ticketMessage.findMany({
        where: { ticketId },
        include: { user: { select: { name: true, role: true } } },
      }),
      prisma.ticketActivity.findMany({
        where: { ticketId, ...(role === 'client' ? { action: { in: CLIENT_VISIBLE_ACTIONS } } : {}) },
        include: { user: { select: { name: true, role: true } } },
      }),
    ]);

    const items = [
      ...messages.map((m) => ({
        kind: 'message' as const,
        id: `m-${m.id}`,
        created_at: m.createdAt,
        user_id: m.userId,
        author_name: m.user?.name ?? 'Former team member',
        author_role: m.user?.role ?? 'admin',
        message: m.message,
      })),
      ...activity.map((a) => ({
        kind: 'activity' as const,
        id: `a-${a.id}`,
        created_at: a.createdAt,
        user_id: a.userId,
        author_name: a.user?.name ?? 'Someone',
        author_role: a.user?.role ?? 'admin',
        action: a.action,
        detail: a.detail,
      })),
    ].sort((x, y) => x.created_at.getTime() - y.created_at.getTime());

    res.json({ items });
  } catch (err) {
    next(err);
  }
}
