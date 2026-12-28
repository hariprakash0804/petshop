import request from 'supertest';
import { PermissionKey, RoleName } from '@petshop/shared';
import { createApp } from '../src/app';
import { signAccessToken } from '../src/utils/crypto';
import { roleService } from '../src/modules/auth/role.service';

jest.mock('../src/modules/auth/role.service', () => ({
  roleService: {
    assignRole: jest.fn().mockResolvedValue(true),
  },
}));

describe('GraphQL Auth & RBAC Integration', () => {
  it('blocks unauthenticated user from me query', async () => {
    const { app, apolloServer } = await createApp();
    try {
      const res = await request(app)
        .post('/graphql')
        .send({ query: '{ me { id email } }' });

      expect(res.status).toBe(200);
      expect(res.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    } finally {
      await apolloServer.stop();
    }
  });

  it('blocks customer from adminAuditCheck and allows admin', async () => {
    const { app, apolloServer } = await createApp();
    try {
      const customerToken = signAccessToken({
        sub: 'cust-1',
        email: 'cust@example.com',
        roles: [RoleName.CUSTOMER],
        permissions: [],
      });

      const custRes = await request(app)
        .post('/graphql')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ query: '{ adminAuditCheck }' });

      expect(custRes.body.errors[0].extensions.code).toBe('FORBIDDEN');

      const adminToken = signAccessToken({
        sub: 'adm-1',
        email: 'adm@example.com',
        roles: [RoleName.ADMIN],
        permissions: [PermissionKey.ANALYTICS_READ],
      });

      const admRes = await request(app)
        .post('/graphql')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ query: '{ adminAuditCheck }' });

      expect(admRes.body.errors).toBeUndefined();
      expect(admRes.body.data.adminAuditCheck).toBe(true);
    } finally {
      await apolloServer.stop();
    }
  });

  it('allows super admin to call assignRole mutation', async () => {
    const { app, apolloServer } = await createApp();
    try {
      const superToken = signAccessToken({
        sub: 'super-1',
        email: 'super@example.com',
        roles: [RoleName.SUPER_ADMIN],
        permissions: [],
      });

      const res = await request(app)
        .post('/graphql')
        .set('Authorization', `Bearer ${superToken}`)
        .send({
          query: `mutation { assignRole(userId: "user-123", role: ADMIN) }`,
        });

      expect(res.body.errors).toBeUndefined();
      expect(res.body.data.assignRole).toBe(true);
      expect(roleService.assignRole).toHaveBeenCalled();
    } finally {
      await apolloServer.stop();
    }
  });
});
