import { Router } from 'express';
import * as leads from '../controllers/leadController';
import { authenticate, requireStaff } from '../middleware/auth';

// Sales pipeline. Open to admin/staff/sales for viewing; the controller
// enforces that sales users only edit leads they created.
const router = Router();

router.use(authenticate, requireStaff);

router.get('/', leads.list);
router.get('/summary', leads.summary); // must precede /:id
router.get('/follow-ups', leads.followUps); // must precede /:id
router.get('/:id', leads.getById);
router.post('/', leads.create);
router.put('/:id', leads.update);
router.delete('/:id', leads.remove);

router.post('/:id/activities', leads.addActivity);
router.delete('/:id/activities/:activityId', leads.removeActivity);

router.post('/:id/convert', leads.convert);

export default router;
