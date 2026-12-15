import { Request, Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AppError } from '../middleware/errorHandler';

// Every handler here sits behind requireAdmin in routes/tickets.ts. Internal
// notes must never be reachable by a client.

type NoteWithAuthor = {
  id: number;
  ticketId: number;
  userId: number | null;
  note: string;
  createdAt: Date;
  user: { name: string } | null;
};

function serializeNote(n: NoteWithAuthor) {
  return {
    id: n.id,
    ticket_id: n.ticketId,
    user_id: n.userId,
    note: n.note,
    created_at: n.createdAt,
    author_name: n.user?.name ?? 'Former team member',
  };
}

async function assertTicketExists(ticketId: number) {
  if (!Number.isInteger(ticketId)) throw new AppError('Ticket not found', 404);
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, select: { id: true } });
  if (!ticket) throw new AppError('Ticket not found', 404);
}

export async function listInternalNotes(req: Request, res: Response, next: NextFunction) {
  try {
    const ticketId = parseInt(req.params.id);
    await assertTicketExists(ticketId);

    const notes = await prisma.ticketInternalNote.findMany({
      where: { ticketId },
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true } } },
    });

    res.json({ notes: notes.map(serializeNote) });
  } catch (err) {
    next(err);
  }
}

export async function createInternalNote(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const ticketId = parseInt(req.params.id);
    const { note } = req.body;

    if (typeof note !== 'string' || !note.trim()) throw new AppError('Note cannot be empty', 400);
    await assertTicketExists(ticketId);

    const created = await prisma.ticketInternalNote.create({
      data: { ticketId, userId, note: note.trim() },
      include: { user: { select: { name: true } } },
    });

    res.status(201).json({ note: serializeNote(created) });
  } catch (err) {
    next(err);
  }
}

export async function deleteInternalNote(req: Request, res: Response, next: NextFunction) {
  try {
    const ticketId = parseInt(req.params.id);
    const noteId = parseInt(req.params.noteId);

    // Scoped to the ticket in the URL so a note id can't be deleted via another ticket's route
    const result = await prisma.ticketInternalNote.deleteMany({ where: { id: noteId, ticketId } });
    if (result.count === 0) throw new AppError('Note not found', 404);

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
