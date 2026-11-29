import { describe, expect, it } from 'vitest';
import request from 'supertest';

import app from '../../../src/app.js';
import { prisma } from '../../../src/utils/prisma/prisma-client.js';
import { createTestPatient, createTestToken, createTestUser, csrfHeaders } from '../helpers.js';

const MIB = 1024 * 1024;

// Through the real app, where the body parsers, CSRF check and binary response live.
describe('medical documents over HTTP', () => {
  it('holds more attachments than one 15 MiB request could carry, and downloads them byte for byte', async () => {
    const user = await createTestUser();
    const patient = await createTestPatient(user.id);
    const record = await prisma.medicalRecord.create({ data: { patientId: patient.id, name: 'Ana' } });
    const auth = { Cookie: `token=${createTestToken(user)}`, ...csrfHeaders() };
    const base = `/v1/medical-records/${record.id}`;
    const files = [ 1, 2, 3 ].map((n) => Buffer.alloc(5 * MIB, n));

    const ids: string[] = [];
    for (const [ n, bytes ] of files.entries()) {
      const res = await request(app).post(`${base}/documents`).set(auth)
        .send({ name: `archivo-${n}.bin`, data: `data:application/octet-stream;base64,${bytes.toString('base64')}` });
      expect(res.status).toBe(201);
      ids.push(res.body.data.id);
    }

    const read = await request(app).get(base).set(auth);
    expect(read.status).toBe(200);
    expect(read.body.data.documents).toHaveLength(3);
    expect(read.text.length).toBeLessThan(10_000);

    const download = await request(app).get(`${base}/documents/${ids[ 2 ]}`).set(auth).buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(download.status).toBe(200);
    expect(download.headers[ 'content-type' ]).toBe('application/octet-stream');
    expect(download.headers[ 'content-disposition' ]).toBe('attachment');
    expect(Buffer.compare(download.body as Buffer, files[ 2 ]!)).toBe(0);

    const withoutCsrf = await request(app).delete(`${base}/documents/${ids[ 0 ]}`).set({ Cookie: auth.Cookie });
    expect(withoutCsrf.status).toBe(403);
    expect((await request(app).delete(`${base}/documents/${ids[ 0 ]}`).set(auth)).status).toBe(200);
  }, 60_000);
});
