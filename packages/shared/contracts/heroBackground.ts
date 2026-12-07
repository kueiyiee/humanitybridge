import { z } from 'zod';

export const HERO_BACKGROUND_MAX_ITEMS = 24;

export const heroBackgroundItemSchema = z.object({
  mediaId: z.number().int().positive(),
  originalFilename: z.string().trim().min(1).max(255),
  altText: z.string().trim().min(10).max(255),
  description: z.string().trim().max(800),
  displayOrder: z.number().int().min(0).max(HERO_BACKGROUND_MAX_ITEMS - 1),
  isActive: z.boolean(),
  focalX: z.number().int().min(0).max(100),
  focalY: z.number().int().min(0).max(100),
});

export const heroBackgroundCollectionSchema = z.object({
  items: z.array(heroBackgroundItemSchema).max(HERO_BACKGROUND_MAX_ITEMS),
}).superRefine(({ items }, context) => {
  const mediaIds = new Set<number>();
  const displayOrders = new Set<number>();
  items.forEach((item, index) => {
    if (mediaIds.has(item.mediaId)) {
      context.addIssue({ code: 'custom', path: ['items', index, 'mediaId'], message: 'A photograph can only appear once.' });
    }
    if (displayOrders.has(item.displayOrder)) {
      context.addIssue({ code: 'custom', path: ['items', index, 'displayOrder'], message: 'Each photograph needs a unique position.' });
    }
    mediaIds.add(item.mediaId);
    displayOrders.add(item.displayOrder);
  });
});

export type HeroBackgroundItemInput = z.infer<typeof heroBackgroundItemSchema>;
