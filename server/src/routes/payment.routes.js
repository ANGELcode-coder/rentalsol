import { Router } from 'express';
import * as payments from '../controllers/payment.controller.js';
import { requireAuth, requireActiveAccount } from '../middleware/auth.js';
import { strictLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/webhook', payments.paymentWebhook);
router.post('/webhook/:provider', payments.paymentWebhookForProvider);

router.use(requireAuth);
router.post('/initiate', requireActiveAccount, strictLimiter, payments.initiatePayment);
router.post('/confirm', requireActiveAccount, strictLimiter, payments.confirmPayment);
router.get('/mine', payments.myPayments);
router.get('/:ref', payments.getPayment);
router.get('/:ref/receipt', payments.paymentReceipt);

export default router;
