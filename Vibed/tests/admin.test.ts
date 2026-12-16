import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reportkahaal, user_daayitwa, verify } from '@prisma/client';

const { mockPrisma, mockRedis, mockEmail, mockStorage } = vi.hoisted(() => {
  process.env.nodeenv = 'test';
  process.env.port = '5000';
  process.env.databaseurl = 'postgresql://postgres:postgres@localhost:5432/test';
  process.env.redisurl = 'redis://localhost:6379';
  process.env.jwtaccesssecret = 'test-access-secret-123456';
  process.env.jwtrefreshsecret = 'test-refresh-secret-123456';

  const prismaObj = {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    recordimp: {
      upsert: vi.fn(),
    },
    submission_onboard: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    alumni_profile: {
      upsert: vi.fn(),
    },
    report: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    activity: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  prismaObj.$transaction.mockImplementation(async (arg: unknown) => {
    if (typeof arg === 'function') {
      return (arg as (tx: typeof prismaObj) => Promise<unknown>)(prismaObj);
    }
    if (Array.isArray(arg)) {
      return Promise.all(arg);
    }
    return arg;
  });

  return {
    mockPrisma: prismaObj,
    mockRedis: {
      keys: vi.fn(async () => ['refresh:user-1:jti-1']),
      del: vi.fn(async () => 1),
      get: vi.fn(async () => null),
      set: vi.fn(async () => 'OK'),
      incr: vi.fn(async () => 1),
      expire: vi.fn(async () => 1),
    },
    mockEmail: {
      sendotpmail: vi.fn(async () => undefined),
      send_rawat_wala_email: vi.fn(async () => undefined),
    },
    mockStorage: {
      get_achawaladoc: vi.fn(async () => 'https://signed.example.com/doc.pdf'),
    },
  };
});

vi.mock('../../src/config/db', () => ({ default: mockPrisma }));
vi.mock('../../src/config/redis_ke_listeners', () => ({ default: mockRedis }));
vi.mock('../../src/services/email.service', () => mockEmail);
vi.mock('../../src/services/storage.service', () => mockStorage);

import app from '../../src/router_ka_baap';
import { sign_token } from '../../src/utils/jwt';

const adminId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const studentId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const subId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('Admin Routes', () => {
  const adminToken = sign_token({
    userId: adminId,
    role: user_daayitwa.admin,
  });

  const studentToken = sign_token({
    userId: studentId,
    role: user_daayitwa.student,
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('denies non-admin users from accessing admin routes', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: studentId,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
    });

    const res = await request(app)
      .get('/api/admin/verifications')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(403);
  });

  it('parses and upserts valid CSV rows while reporting invalid rows', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: adminId,
      role: user_daayitwa.admin,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: null,
      batch: null,
    });
    mockPrisma.recordimp.upsert.mockResolvedValue({ id: 'rec-1' });

    const csvContent = [
      'roll_no,name,batch,branch,cmail,cphone',
      'BT20CSE012,Rohan Deshmukh,2024,CSE,rohan@gmail.com,+919000000001',
      ',Invalid Row,abc,CSE,,',
    ].join('\n');

    const res = await request(app)
      .post('/api/admin/csv-import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csvContent), {
        filename: 'batch2024.csv',
        contentType: 'text/csv',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.importedCount).toBe(1);
    expect(res.body.data.errorCount).toBe(1);
    expect(mockPrisma.recordimp.upsert).toHaveBeenCalledTimes(1);
  });

  it('approves pending alumni verification submission and notifies applicant', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: adminId,
      role: user_daayitwa.admin,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: null,
      batch: null,
    });
    mockPrisma.submission_onboard.findUnique.mockResolvedValueOnce({
      id: subId,
      userId: 'alum-1',
      dockey: 'verifications/alum-1/doc.pdf',
      linkedinurl: 'https://www.linkedin.com/in/alum-1',
      status: verify.pending,
      user: {
        id: 'alum-1',
        personalEmail: 'alum1@gmail.com',
      },
    });
    mockPrisma.submission_onboard.update.mockResolvedValueOnce({
      id: subId,
      status: verify.verified,
    });

    const res = await request(app)
      .patch(`/api/admin/verifications/${subId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: verify.verified });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(verify.verified);
    expect(mockEmail.send_rawat_wala_email).toHaveBeenCalledWith(
      'alum1@gmail.com',
      true,
      undefined
    );
  });

  it('requires rejectionReason when rejecting verification submission', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: adminId,
      role: user_daayitwa.admin,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: null,
      batch: null,
    });

    const res = await request(app)
      .patch(`/api/admin/verifications/${subId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: verify.rejected });

    expect(res.status).toBe(400);
  });

  it('suspends a user and revokes their refresh tokens', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: adminId,
        role: user_daayitwa.admin,
        verificationStatus: verify.verified,
        isSuspended: false,
        rollNo: null,
        batch: null,
      })
      .mockResolvedValueOnce({
        id: studentId,
        name: 'Spammer Student',
      });
    mockPrisma.user.update.mockResolvedValueOnce({
      id: studentId,
      name: 'Spammer Student',
      role: user_daayitwa.student,
      isSuspended: true,
    });

    const res = await request(app)
      .patch(`/api/admin/users/${studentId}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isSuspended: true, reason: 'Repeated spam reports' });

    expect(res.status).toBe(200);
    expect(res.body.data.isSuspended).toBe(true);
    expect(mockRedis.del).toHaveBeenCalledTimes(1);

    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: adminId,
      role: user_daayitwa.admin,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: null,
      batch: null,
    });
    mockPrisma.report.findUnique.mockResolvedValueOnce({
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      reportedUserId: studentId,
      status: reportkahaal.open,
    });
    mockPrisma.report.update.mockResolvedValueOnce({
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      status: reportkahaal.resolved,
    });

    const repRes = await request(app)
      .patch('/api/admin/reports/dddddddd-dddd-4ddd-8ddd-dddddddddddd/resolve')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: reportkahaal.resolved, suspendReportedUser: true });

    expect(repRes.status).toBe(200);
    expect(repRes.body.data.status).toBe(reportkahaal.resolved);
  });
});
