// NOTE: "Project" in the database/API is shown to users as a "Task".
import { Request, Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AppError } from '../middleware/errorHandler';
import { sendStoredFile } from '../utils/files';

const MAX_ATTACHMENTS_PER_TASK = 10;

function idParam(value: string, what = 'id'): number {
  const n = parseInt(value, 10);
  if (!Number.isInteger(n)) throw new AppError(`Invalid ${what}`, 400);
  return n;
}

const metaSelect = {
  id: true,
  filename: true,
  mimetype: true,
  size: true,
  uploadedAt: true,
  uploadedBy: { select: { id: true, name: true } },
} as const;

export async function upload(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const projectId = idParam(req.params.id);
    const files = req.files as Express.Multer.File[] | undefined;

    const task = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!task) throw new AppError('Task not found', 404);
    if (!files || files.length === 0) throw new AppError('No files uploaded', 400);

    const existing = await prisma.taskAttachment.count({ where: { projectId } });
    if (existing + files.length > MAX_ATTACHMENTS_PER_TASK) {
      throw new AppError(`Maximum ${MAX_ATTACHMENTS_PER_TASK} attachments per task`, 400);
    }

    const created = await prisma.$transaction(async (tx) => {
      const rows = [];
      for (const file of files) {
        rows.push(
          await tx.taskAttachment.create({
            data: {
              projectId,
              uploadedById: userId,
              filename: file.originalname,
              mimetype: file.mimetype,
              size: file.size,
              data: Buffer.from(file.buffer),
            },
            select: metaSelect,
          })
        );
      }
      await tx.taskUpdate.create({
        data: {
          projectId,
          userId,
          type: 'attachment_added',
          body: files.length === 1 ? `attached "${files[0].originalname}"` : `attached ${files.length} files`,
        },
      });
      return rows;
    });

    res.status(201).json({ attachments: created });
  } catch (err) {
    next(err);
  }
}

export async function download(req: Request, res: Response, next: NextFunction) {
  try {
    const projectId = idParam(req.params.id);
    const attachmentId = idParam(req.params.attachmentId, 'attachment id');

    // Scoped to the task in the URL
    const file = await prisma.taskAttachment.findFirst({ where: { id: attachmentId, projectId } });
    if (!file) throw new AppError('Attachment not found', 404);

    sendStoredFile(res, { data: file.data, filename: file.filename, mimetype: file.mimetype });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.user!;
    const projectId = idParam(req.params.id);
    const attachmentId = idParam(req.params.attachmentId, 'attachment id');

    const file = await prisma.taskAttachment.findFirst({
      where: { id: attachmentId, projectId },
      select: { id: true, filename: true },
    });
    if (!file) throw new AppError('Attachment not found', 404);

    await prisma.$transaction([
      prisma.taskAttachment.delete({ where: { id: attachmentId } }),
      prisma.taskUpdate.create({
        data: { projectId, userId, type: 'attachment_removed', body: `removed "${file.filename}"` },
      }),
    ]);

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
