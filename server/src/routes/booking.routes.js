import { Router } from 'express';
import * as bookings from '../controllers/booking.controller.js';
import { requireAuth, requireRole, requireActiveAccount } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

router.post('/', requireActiveAccount, requireRole('client'), bookings.createBooking);
router.get('/mine', requireRole('client'), bookings.myBookings);
router.get('/providers/mine', requireActiveAccount, requireRole('provider'), bookings.providerBookings);
router.get('/:ref', bookings.getBooking);
router.put('/:ref/status', requireActiveAccount, bookings.updateBookingStatus);

export default router;