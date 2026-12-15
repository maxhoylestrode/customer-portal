import { Router } from 'express';
import * as projects from '../controllers/projectController';
import * as attachments from '../controllers/taskAttachmentController';
import { authenticate, requireStaff, denyRole } from '../middleware/auth';
import { upload } from '../middleware/upload';
import { convertHeicUploads } from '../utils/heic';
import { maxRequestSize } from '../middleware/requestSize';

const MAX_TASK_UPLOAD_MB = 100;

// NOTE: "Project" in the database/API is shown to users as a "Task".
const router = Router();

router.use(authenticate, requireStaff);
router.use(denyRole('sales')); // Sales staff cannot access tasks

router.get('/', projects.list);
router.get('/:id', projects.getById);
router.post('/', projects.create);
router.put('/:id', projects.update);
router.delete('/:id', projects.remove);

// Updates feed (comments)
router.post('/:id/updates', projects.addUpdate);
router.delete('/:id/updates/:updateId', projects.removeUpdate);

// Attachments
router.post('/:id/attachments', maxRequestSize(MAX_TASK_UPLOAD_MB), upload.array('attachments', 5), convertHeicUploads, attachments.upload);
router.get('/:id/attachments/:attachmentId', attachments.download);
router.delete('/:id/attachments/:attachmentId', attachments.remove);

// Subtasks
router.post('/:id/subtasks', projects.addSubtask);
router.put('/:id/subtasks/:subtaskId', projects.updateSubtask);
router.delete('/:id/subtasks/:subtaskId', projects.removeSubtask);

export default router;
