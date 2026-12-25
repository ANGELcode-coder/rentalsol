import { Router } from 'express';
import * as listings from '../controllers/listing.controller.js';
import { requireAuth, requireRole, requireActiveAccount, optionalAuth } from '../middleware/auth.js';

const router = Router();

// Public browse
router.get('/', optionalAuth, listings.listListings);
router.get('/stats/mine', requireAuth, requireActiveAccount, requireRole('owner', 'agent'), listings.listingStats);
router.get('/mine', requireAuth, requireRole('owner', 'agent', 'admin'), listings.myListings);
router.get('/enquiries/mine', requireAuth, requireRole('owner', 'agent', 'admin'), listings.myListingEnquiries);
router.get('/enquiries/submitted', requireAuth, listings.mySubmittedEnquiries);
router.get('/:id', listings.getListing);

// Enquiry (public, but optionally auth so we can attribute leads)
router.post('/:id/enquiry', optionalAuth, listings.createEnquiry);

// Owner/Agent CRUD
router.post('/', requireAuth, requireActiveAccount, requireRole('owner', 'agent', 'admin'), listings.createListing);
router.put('/:id', requireAuth, requireActiveAccount, requireRole('owner', 'agent', 'admin'), listings.updateListing);
router.delete('/:id', requireAuth, requireActiveAccount, requireRole('owner', 'agent', 'admin'), listings.deleteListing);

export default router;