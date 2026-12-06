export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'HumanityBridge SS REST API',
    version: '1.0.0',
    description:
      'Humanitarian storytelling, verified case management, campaign fundraising, and safeguarding API for HumanityBridge SS.',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/auth/login': {
      post: { summary: 'Authenticate user and issue HTTP-only session cookie', tags: ['Authentication'] },
    },
    '/auth/me': {
      get: { summary: 'Return authenticated user profile and permissions', tags: ['Authentication'] },
    },
    '/public/overview': {
      get: { summary: 'Load verified public statistics, featured content, and editable site content', tags: ['Public Site'] },
    },
    '/stories': {
      get: {
        summary: 'Search and paginate publicly approved stories; response includes page metadata',
        tags: ['Public Stories'],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
          { name: 'q', in: 'query', schema: { type: 'string', maxLength: 120 } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
        ],
      },
    },
    '/stories/{slug}': {
      get: { summary: 'Fetch single published humanitarian story by slug', tags: ['Public Stories'] },
    },
    '/cases': {
      get: {
        summary: 'Search and paginate verified public cases (confidential contact data excluded)',
        tags: ['Humanitarian Cases'],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
          { name: 'q', in: 'query', schema: { type: 'string', maxLength: 120 } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'region', in: 'query', schema: { type: 'string' } },
          { name: 'urgency', in: 'query', schema: { type: 'string', enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] } },
        ],
      },
    },
    '/cases/{reference}': {
      get: { summary: 'Fetch verified public case details & QR verification summary', tags: ['Humanitarian Cases'] },
    },
    '/campaigns': {
      get: {
        summary: 'Search and paginate currently public active and completed campaigns with verified totals',
        tags: ['Campaigns'],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
          { name: 'q', in: 'query', schema: { type: 'string', maxLength: 120 } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['ACTIVE', 'COMPLETED'] } },
        ],
      },
    },
    '/campaigns/{slug}': {
      get: { summary: 'Fetch campaign details and linked verified cases', tags: ['Campaigns'] },
    },
    '/donations': {
      post: { summary: 'Initiate a donation intent via configured PaymentAdapter', tags: ['Donations'] },
    },
    '/donations/webhook': {
      post: { summary: 'Idempotent HMAC-verified payment provider confirmation callback', tags: ['Donations'] },
    },
    '/donations/{reference}/status': {
      get: { summary: 'Check donation verification status and receipt', tags: ['Donations'] },
    },
    '/coordinator/dashboard': {
      get: { summary: 'Community Coordinator personal dashboard metrics', tags: ['Coordinator'] },
    },
    '/coordinator/cases': {
      get: { summary: 'List coordinator own submitted cases', tags: ['Coordinator'] },
      post: { summary: 'Submit or save draft humanitarian case', tags: ['Coordinator'] },
    },
    '/coordinator/stories': {
      post: { summary: 'Submit humanitarian story with explicit consent flags', tags: ['Coordinator'] },
    },
    '/coordinator/reports': {
      post: { summary: 'Submit field visit & assistance delivery report', tags: ['Coordinator'] },
    },
    '/admin/dashboard': {
      get: { summary: 'Executive Overview live relational statistics (PLATFORM_ADMIN only)', tags: ['Admin'] },
    },
    '/admin/users': {
      get: { summary: 'List and filter platform accounts (PLATFORM_ADMIN only)', tags: ['Admin'] },
    },
    '/admin/cases/{id}/verify': {
      patch: { summary: 'Verify, reject, or request info on a submitted case', tags: ['Admin'] },
    },
    '/admin/stories/{id}/review': {
      patch: { summary: 'Approve, publish, reject, or archive a story', tags: ['Admin'] },
    },
    '/admin/campaigns': {
      post: { summary: 'Create or update humanitarian campaign', tags: ['Admin'] },
    },
    '/admin/donations': {
      get: { summary: 'View and reconcile donations and refunds', tags: ['Admin'] },
    },
    '/admin/audit-logs': {
      get: { summary: 'Inspect immutable administrative and security audit trail', tags: ['Admin'] },
    },
    '/admin/site-content': {
      get: { summary: 'Read homepage and footer content (admin:settings:manage)', tags: ['Admin', 'Public Site'] },
      put: { summary: 'Update validated public homepage and footer content (admin:settings:manage)', tags: ['Admin', 'Public Site'] },
    },
  },
};
