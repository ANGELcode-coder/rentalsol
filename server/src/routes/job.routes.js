import { Router } from 'express';
import * as jobs from '../controllers/job.controller.js';
import { requireAuth, requireRole, requireActiveAccount } from '../middleware/auth.js';

const router = Router();

// Public job browse
router.get('/', jobs.listJobs);

// Employer/seeker collections (must be registered before /:id)
router.get('/mine', requireAuth, requireRole('employer', 'admin'), jobs.myJobs);
router.get('/mine/applications', requireAuth, jobs.myApplications);
router.post('/:id/apply', requireAuth, requireActiveAccount, jobs.applyToJob);

// Employer: manage jobs
router.post('/', requireAuth, requireActiveAccount, requireRole('employer'), jobs.createJob);
router.put('/:id', requireAuth, requireActiveAccount, requireRole('employer', 'admin'), jobs.updateJob);
router.delete('/:id', requireAuth, requireActiveAccount, requireRole('employer', 'admin'), jobs.deleteJob);

// Employer: job applications
router.get('/:id/applications', requireAuth, requireActiveAccount, requireRole('employer'), jobs.jobApplications);
router.put('/:id/applications/:appId/status', requireAuth, requireActiveAccount, requireRole('employer', 'admin'), jobs.updateApplicationStatus);

router.get('/:id', jobs.getJob);

export default router;