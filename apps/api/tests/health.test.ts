import request from 'supertest';
import { createApp } from '../src/app';

describe('API Health & GraphQL Bootstrap', () => {
  it('GET /health returns 200 ok', async () => {
    const { app, apolloServer } = await createApp();
    try {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('petshop-api');
    } finally {
      await apolloServer.stop();
    }
  });

  it('POST /graphql health query returns ok', async () => {
    const { app, apolloServer } = await createApp();
    try {
      const res = await request(app)
        .post('/graphql')
        .send({ query: '{ health { status service } }' });

      expect(res.status).toBe(200);
      expect(res.body.data.health).toEqual({
        status: 'ok',
        service: 'petshop-api',
      });
    } finally {
      await apolloServer.stop();
    }
  });
});
