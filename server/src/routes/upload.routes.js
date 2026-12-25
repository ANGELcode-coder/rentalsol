import { Router } from 'express';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { strictLimiter } from '../middleware/rateLimiter.js';
import { uploadSingle, uploadFile, getUpload } from '../controllers/upload.controller.js';

const router = Router();

router.post('/', requireAuth, strictLimiter, uploadSingle, uploadFile);
router.get('/:id', optionalAuth, getUpload);

export default router;
