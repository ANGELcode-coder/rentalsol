import { Router } from 'express';
import { chat } from '../controllers/support.controller.js';
import { supportChatLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/chat', supportChatLimiter, chat);

export default router;
