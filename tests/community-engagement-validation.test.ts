import assert from 'node:assert/strict';
import test from 'node:test';
import {
  communityCommentModerationSchema,
  publicCommunityCommentSchema,
  publicSupportContributionSchema,
  supportContributionReviewSchema,
} from '../packages/shared/validation/index';

test('external support requires a valid transfer record and published target identifier', () => {
  const valid = publicSupportContributionSchema.safeParse({
    targetType: 'CAMPAIGN',
    targetIdentifier: 'water-access',
    contributionType: 'MONETARY',
    donorName: 'Community Supporter',
    donorEmail: 'supporter@example.org',
    amount: '25.00',
    currency: 'usd',
    paymentMethod: 'BANK_TRANSFER',
    paymentProvider: 'Verified Bank',
    paymentReference: 'TX-43821',
    paymentDate: '2026-03-14',
  });
  assert.equal(valid.success, true);
  if (valid.success && valid.data.contributionType === 'MONETARY') {
    assert.equal(valid.data.currency, 'USD');
  }

  const missingTarget = publicSupportContributionSchema.safeParse({
    targetType: 'CASE',
    contributionType: 'IN_KIND',
    itemType: 'FOOD',
    itemDescription: 'Shelf-stable food parcels for families.',
    quantity: '20 parcels',
    donorName: 'Community Supporter',
    donorEmail: 'supporter@example.org',
  });
  assert.equal(missingTarget.success, false);

  const invalidTransfer = publicSupportContributionSchema.safeParse({
    targetType: 'GENERAL',
    contributionType: 'MONETARY',
    donorName: 'Community Supporter',
    donorEmail: 'supporter@example.org',
    amount: '25.00',
    currency: 'USD',
    paymentMethod: 'BANK_TRANSFER',
    paymentProvider: 'Verified Bank',
    paymentReference: 'x',
    paymentDate: '2026-02-31',
  });
  assert.equal(invalidTransfer.success, false);
});

test('public comment and moderation schemas enforce safe publication decisions', () => {
  const comment = publicCommunityCommentSchema.safeParse({
    resourceType: 'STORY',
    resourceIdentifier: 'community-story',
    authorName: 'Community Supporter',
    authorEmail: 'supporter@example.org',
    isAnonymous: 'true',
    commentBody: 'Wishing your community strength and support.',
  });
  assert.equal(comment.success, true);

  assert.equal(communityCommentModerationSchema.safeParse({ decision: 'REJECTED' }).success, false);
  assert.equal(communityCommentModerationSchema.safeParse({
    decision: 'REJECTED',
    moderationNotes: 'Contains private identifying information.',
  }).success, true);
  assert.equal(supportContributionReviewSchema.safeParse({
    decision: 'VERIFIED',
    reviewNotes: 'Transfer matched to organisational bank statement.',
  }).success, true);
});
