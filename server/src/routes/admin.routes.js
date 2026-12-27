import { Router } from 'express';
import * as users from '../controllers/user.controller.js';
import * as mod from '../controllers/moderation.controller.js';
import * as stats from '../controllers/stats.controller.js';
import * as kyc from '../controllers/kyc.controller.js';
import * as concierge from '../controllers/concierge.controller.js';
import { requireAuth, requireRole, requireActiveAccount } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireActiveAccount, requireRole('admin'));

// /api/v1/admin/users
router.get('/users', users.listUsers);
router.put('/users/:id/status', users.setUserStatus);
router.put('/users/:id/verify', users.verifyUser);

// /api/v1/admin/listings
router.get('/listings', mod.listAllListings);
router.put('/listings/:id/status', mod.setListingState);
router.put('/listings/:id/verify', mod.setListingVerified);

// /api/v1/admin/reviews
router.get('/reviews', mod.listAllReviews);
router.put('/reviews/:id/status', mod.setReviewStatus);

// /api/v1/admin/tickets
router.get('/tickets', mod.listAllTickets);
router.put('/tickets/:ref/status', mod.setTicketStatus);

// /api/v1/admin/providers
router.get('/providers', mod.listAllProviders);
router.put('/providers/:id/verify', mod.setProviderVerified);

// /api/v1/admin/concierge
router.get('/concierge', mod.listAllConcierge);
router.patch('/concierge/:id/quote', concierge.quoteConcierge);

// /api/v1/admin/kyc
router.get('/kyc', kyc.listKyc);
router.patch('/kyc/:userId', kyc.reviewKyc);

// /api/v1/admin/stats
router.get('/stats/overview', stats.statsOverview);
router.get('/stats/revenue', stats.revenueStats);
router.get('/stats/listings', stats.listingStats);

export default router;