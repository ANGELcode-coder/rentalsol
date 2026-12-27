import { Router } from 'express';
import * as concierge from '../controllers/concierge.controller.js';
import { requireAuth, requireRole, requireActiveAccount } from '../middleware/auth.js';

const router = Router();

router.get('/catalog', concierge.getConciergeCatalog);

router.use(requireAuth);

router.post('/', requireActiveAccount, requireRole('client'), concierge.createConcierge);
router.get('/mine', requireRole('client'), concierge.myConcierge);
router.get('/providers/mine', requireActiveAccount, requireRole('provider'), concierge.providerConcierge);
router.get('/:ref', concierge.getConcierge);
router.put('/:ref/status', requireActiveAccount, requireRole('admin', 'provider'), concierge.updateConciergeStatus);

export default router;