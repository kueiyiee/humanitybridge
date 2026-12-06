import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { eq } from 'drizzle-orm';
import { db, schema } from '../database/index';
import { AppError, asyncHandler } from '../middleware/errorHandler';

const router = Router();

// Public reference lookups reveal only the minimum information needed to confirm
// processing. Donor identity, amount, currency and payment channel are private.
const donationStatusLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many donation status lookups. Please try again later.',
    data: null,
  },
});

// Step 1: Create an INITIATED donation intent. Never confirms payment from form submission alone.
router.post('/donations', asyncHandler(async (_req, _res) => {
  throw new AppError(503, 'Online donations are not enabled. Use the organisation’s independently published bank-transfer instructions. Transfers are recorded and verified separately by authorised staff.');
}));

// Step 2: Trusted HMAC-signed, idempotent payment provider webhook callback.
router.post('/donations/webhook', asyncHandler(async (_req, _res) => {
  throw new AppError(410, 'Payment webhooks are disabled because HumanityBridge SS does not process online payments.');
}));

// Sandbox simulator trigger: signs a genuine webhook event and dispatches through the exact webhook verifier
router.post('/donations/:reference/sandbox-confirm', asyncHandler(async (_req, _res) => {
  throw new AppError(410, 'Sandbox payment simulation is disabled. Use the external bank transfer evidence workflow.');
}));

router.get(
  '/donations/:reference/status',
  donationStatusLimiter,
  asyncHandler(async (req, res) => {
    const reference = String(req.params.reference).trim();
    if (!reference || reference.length > 128) {
      throw new AppError(404, 'Donation reference not found');
    }

    const rows = await db
      .select({
        status: schema.donations.status,
        confirmedAt: schema.donations.confirmedAt,
        createdAt: schema.donations.createdAt,
      })
      .from(schema.donations)
      .where(eq(schema.donations.donationReference, reference))
      .limit(1);
    const donation = rows[0];
    if (!donation) throw new AppError(404, 'Donation reference not found');

    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Pragma', 'no-cache');
    return res.json({
      success: true,
      message: 'Donation status retrieved',
      data: donation,
    });
  }),
);

export default router;
