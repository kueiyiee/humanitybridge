import { z } from 'zod';

export const PUBLIC_SITE_CONTENT_SETTING_KEY = 'public_site_content';

export const PUBLIC_SITE_ACTION_PATHS = [
  '/stories',
  '/cases',
  '/campaigns',
  '/impact',
  '/about',
  '/get-involved',
  '/donate',
  '/announcements',
  '/policies/safeguarding',
  '/contact',
] as const;

const actionSchema = z.object({
  label: z.string().trim().min(1).max(80),
  path: z.enum(PUBLIC_SITE_ACTION_PATHS),
});

export const publicSiteContentSchema = z.object({
  hero: z.object({
    eyebrow: z.string().trim().min(1).max(90),
    headline: z.string().trim().min(1).max(180),
    description: z.string().trim().min(1).max(600),
    primaryAction: actionSchema,
    secondaryAction: actionSchema,
    imageMediaId: z.number().int().positive().nullable(),
    backgroundMediaIds: z.array(z.number().int().positive()).max(20).default([]),
    imageAltText: z.string().trim().max(255),
    imageCaption: z.string().trim().max(240),
    imageBadge: z.string().trim().max(100),
    proofPoints: z.array(z.string().trim().min(1).max(80)).max(4),
  }),
  impactOverview: z.object({
    eyebrow: z.string().trim().min(1).max(90),
    heading: z.string().trim().min(1).max(180),
    action: actionSchema,
  }),
  campaigns: z.object({
    eyebrow: z.string().trim().min(1).max(90),
    heading: z.string().trim().min(1).max(180),
    description: z.string().trim().min(1).max(600),
    action: actionSchema,
  }),
  stories: z.object({
    eyebrow: z.string().trim().min(1).max(90),
    heading: z.string().trim().min(1).max(180),
    description: z.string().trim().min(1).max(600),
    action: actionSchema,
  }),
  cases: z.object({
    eyebrow: z.string().trim().min(1).max(90),
    heading: z.string().trim().min(1).max(180),
    description: z.string().trim().min(1).max(600),
    action: actionSchema,
  }),
  updates: z.object({
    eyebrow: z.string().trim().min(1).max(90),
    heading: z.string().trim().min(1).max(180),
    action: actionSchema,
  }),
  accountability: z.object({
    eyebrow: z.string().trim().min(1).max(90),
    heading: z.string().trim().min(1).max(180),
    description: z.string().trim().min(1).max(600),
    impactAction: actionSchema,
    safeguardingAction: actionSchema,
    principles: z.array(z.object({
      title: z.string().trim().min(1).max(100),
      description: z.string().trim().min(1).max(240),
    })).min(1).max(6),
  }),
  purpose: z.object({
    eyebrow: z.string().trim().min(1).max(90),
    heading: z.string().trim().min(1).max(180),
    description: z.string().trim().min(1).max(600),
    action: actionSchema,
  }),
  participation: z.object({
    eyebrow: z.string().trim().min(1).max(90),
    heading: z.string().trim().min(1).max(180),
    description: z.string().trim().min(1).max(600),
    primaryAction: actionSchema,
    secondaryAction: actionSchema,
  }),
  footer: z.object({
    description: z.string().trim().min(1).max(400),
    officeRegion: z.string().trim().max(180),
    telephone: z.string().trim().max(80).default(''),
    website: z.union([z.string().trim().url().max(255), z.literal('')]).default(''),
    contactEmail: z.union([z.string().trim().email().max(254), z.literal('')]),
    safeguardingEmail: z.union([z.string().trim().email().max(254), z.literal('')]),
    socialLinks: z.array(z.object({
      label: z.string().trim().min(1).max(40),
      url: z.string().trim().url().max(500).refine((value) => {
        try {
          return new URL(value).protocol === 'https:';
        } catch {
          return false;
        }
      }, 'Social links must use HTTPS.'),
    })).max(8),
  }),
});

export type PublicSiteContent = z.infer<typeof publicSiteContentSchema>;

export const DEFAULT_PUBLIC_SITE_CONTENT: PublicSiteContent = {
  hero: {
    eyebrow: 'Community-led, accountable support',
    headline: 'Every Story Matters. Every Life Deserves Dignity.',
    description: 'HumanityBridge SS helps communities document verified needs, share their experiences with consent, and connect with responsible, accountable support.',
    primaryAction: { label: 'Explore our stories', path: '/stories' },
    secondaryAction: { label: 'Support a community', path: '/cases' },
    imageMediaId: null,
    backgroundMediaIds: [],
    imageAltText: '',
    imageCaption: 'Stronger futures begin with communities leading the way.',
    imageBadge: 'With communities, not for them',
    proofPoints: ['Human review', 'Consent-led storytelling', 'Accountable assistance'],
  },
  impactOverview: {
    eyebrow: 'Public accountability',
    heading: 'Impact, reported with care',
    action: { label: 'How we report', path: '/impact' },
  },
  campaigns: {
    eyebrow: 'Community support',
    heading: 'Support active campaigns',
    description: 'Explore campaigns currently published by HumanityBridge SS. Funding progress reflects confirmed contributions only.',
    action: { label: 'All campaigns', path: '/campaigns' },
  },
  stories: {
    eyebrow: 'Community voices',
    heading: 'Stories of resilience, shared with dignity',
    description: 'Community experiences shared with informed consent and respect.',
    action: { label: 'All stories', path: '/stories' },
  },
  cases: {
    eyebrow: 'Public case directory',
    heading: 'Where support can make a difference',
    description: 'Explore needs reviewed by authorised staff. Personal contact details and precise locations remain private.',
    action: { label: 'People in need', path: '/cases' },
  },
  updates: {
    eyebrow: 'From HumanityBridge SS',
    heading: 'Latest updates',
    action: { label: 'All updates', path: '/announcements' },
  },
  accountability: {
    eyebrow: 'Trust and care',
    heading: 'Every action must be accountable.',
    description: 'Clear safeguards, careful review and reliable records guide how HumanityBridge SS works with communities.',
    impactAction: { label: 'Explore our accountability framework', path: '/impact' },
    safeguardingAction: { label: 'Read our safeguarding policy', path: '/policies/safeguarding' },
    principles: [
      { title: 'Consent-led stories', description: 'People choose how their experiences and images are shared.' },
      { title: 'Human review', description: 'Authorised reviewers assess cases before public listing.' },
      { title: 'Financial records', description: 'Published contribution totals rely on confirmed records.' },
      { title: 'Community safeguarding', description: 'Private details are protected, with added care for children.' },
    ],
  },
  purpose: {
    eyebrow: 'Our purpose',
    heading: 'Technology in service of human dignity.',
    description: 'HumanityBridge SS helps communities document humanitarian needs, share their stories with consent, and connect with responsible support.',
    action: { label: 'About HumanityBridge SS', path: '/about' },
  },
  participation: {
    eyebrow: 'Take part',
    heading: 'Help turn community needs into meaningful action.',
    description: 'Your time, expertise, and partnerships can help communities access responsible support.',
    primaryAction: { label: 'Find a case to support', path: '/cases' },
    secondaryAction: { label: 'Get involved', path: '/get-involved' },
  },
  footer: {
    description: 'Connecting community voices with reviewed humanitarian needs and accountable support.',
    officeRegion: '',
    telephone: '',
    website: '',
    contactEmail: '',
    safeguardingEmail: '',
    socialLinks: [],
  },
};
