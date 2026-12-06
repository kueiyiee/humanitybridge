import assert from 'node:assert/strict';
import test from 'node:test';
import { ADMIN_CENTRE_MODULES, ADMIN_NAV } from '../frontend/src/features/administration/pages/adminNavigation';

test('administration navigation exposes exactly seven primary destinations', () => {
  assert.deepEqual(ADMIN_NAV.map((item) => item.label), [
    'Executive Overview',
    'Unified Publishing Centre',
    'Community & Engagement Centre',
    'Finance & Contributions Centre',
    'People & Operations Centre',
    'Governance & Security Centre',
    'System Administration',
  ]);
  assert.ok(ADMIN_NAV.every((item) => item.id !== 'service-status'));
});

test('consolidated centres retain their permission-gated module destinations', () => {
  assert.deepEqual(ADMIN_CENTRE_MODULES['community-centre'].map((item) => item.id), [
    'community-comments',
    'communications',
    'support-contributions',
    'outreach',
  ]);
  assert.deepEqual(ADMIN_CENTRE_MODULES['finance-centre'].map((item) => item.id), [
    'financials',
    'bank-transfers',
    'contribution-verification',
    'financial-reports',
  ]);
  assert.deepEqual(ADMIN_CENTRE_MODULES['people-centre'].map((item) => item.id), [
    'users',
    'notifications',
  ]);
  assert.deepEqual(ADMIN_CENTRE_MODULES['governance-centre'].map((item) => item.id), [
    'safeguarding',
    'documents',
    'audit',
    'security',
  ]);
  assert.deepEqual(ADMIN_CENTRE_MODULES['system-administration'].map((item) => item.id), [
    'settings',
    'system-configuration',
    'service-status',
  ]);

  const financialReports = ADMIN_CENTRE_MODULES['finance-centre'].find((item) => item.id === 'financial-reports');
  assert.ok(financialReports);
  assert.equal(financialReports.permission, 'admin:donations:reconcile');

  for (const [centreId, modules] of Object.entries(ADMIN_CENTRE_MODULES)) {
    const centre = ADMIN_NAV.find((item) => item.id === centreId);
    assert.ok(centre);
    const centrePermissions = new Set(centre.permissions || []);
    for (const module of modules) {
      const requiredPermissions = [
        ...(module.permission ? [module.permission] : []),
        ...(module.permissions || []),
      ];
      assert.ok(requiredPermissions.length > 0, `${module.id} must retain an authorization requirement`);
      assert.ok(requiredPermissions.some((permission) => centrePermissions.has(permission)), `${module.id} must be accessible from its primary centre`);
    }
  }
});
