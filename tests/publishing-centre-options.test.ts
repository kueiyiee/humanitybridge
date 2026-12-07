import assert from 'node:assert/strict';
import test from 'node:test';
import { PUBLISHING_CATEGORIES } from '../frontend/src/features/publishing/pages/UnifiedPublishingCentre';

test('publishing centre preserves the five existing options and adds hero media as option six', () => {
  assert.deepEqual(PUBLISHING_CATEGORIES.map(({ label }) => label), [
    'General Post',
    'News & Announcement',
    'Story',
    'Campaigns',
    'Community Update',
    'Hero Background Media',
  ]);
  assert.deepEqual(PUBLISHING_CATEGORIES[5].permissions, ['admin:settings:manage']);
});
