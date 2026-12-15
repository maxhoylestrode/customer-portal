import { Router } from 'express';
import {
  getTickets,
  createTicket,
  getTicket,
  updateTicket,
  deleteTicket,
  uploadAttachment,
  downloadAttachment,
  deleteAttachment,
} from '../controllers/ticketController';
import { listMessages, createMessage } from '../controllers/ticketMessageController';
import { getFeed } from '../controllers/ticketFeedController';
import { listInternalNotes, createInternalNote, deleteInternalNote } from '../controllers/ticketInternalNoteController';
import { authenticate, requireAdmin, requireRole } from '../middleware/auth';
import { upload } from '../middleware/upload';
import { convertHeicUploads } from '../utils/heic';
import { maxRequestSize } from '../middleware/requestSize';

const MAX_TICKET_UPLOAD_MB = 100;

const router = Router();

// Tickets are a client <-> admin concern only — staff/sales never had a UI
// path to these routes, but nothing stopped them calling the API directly.
router.use(authenticate, requireRole('client', 'admin'));

router.get('/', getTickets);
router.post('/', maxRequestSize(MAX_TICKET_UPLOAD_MB), upload.array('attachments', 5), convertHeicUploads, createTicket);
router.get('/:id', getTicket);
router.patch('/:id', updateTicket);
router.delete('/:id', requireAdmin, deleteTicket);

router.post('/:id/attachments', maxRequestSize(MAX_TICKET_UPLOAD_MB), upload.array('attachments', 5), convertHeicUploads, uploadAttachment);
router.get('/:id/attachments/:attachmentId', downloadAttachment);
router.delete('/:id/attachments/:attachmentId', deleteAttachment);

router.get('/:id/messages', listMessages);
router.get('/:id/feed', getFeed);
router.post('/:id/messages', createMessage);

// Admin-only: never visible to the client
router.get('/:id/internal-notes', requireAdmin, listInternalNotes);
router.post('/:id/internal-notes', requireAdmin, createInternalNote);
router.delete('/:id/internal-notes/:noteId', requireAdmin, deleteInternalNote);

export default router;
