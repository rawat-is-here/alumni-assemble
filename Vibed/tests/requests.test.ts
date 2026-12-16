import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  available_yesorno,
  requeststatus,
  requesttype,
  user_daayitwa,
  verify,
} from '@prisma/client';

const { mockPrisma, mockRedis, mockRequestCoach, mockSpamDetector } = vi.hoisted(
  () => {
    process.env.nodeenv = 'test';
    process.env.port = '5000';
    process.env.databaseurl = 'postgresql://postgres:postgres@localhost:5432/test';
    process.env.redisurl = 'redis://localhost:6379';
    process.env.jwtaccesssecret = 'test-access-secret-123456';
    process.env.jwtrefreshsecret = 'test-refresh-secret-123456';

    const prismaObj = {
      user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
      },
      alumni_profile: {
        findUnique: vi.fn(),
        update: vi.fn(),
        create: vi.fn(),
      },
      request: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      report: {
        findFirst: vi.fn(),
      },
      activity: {
        create: vi.fn(),
        createMany: vi.fn(),
      },
      $transaction: vi.fn(),
    };
    prismaObj.$transaction.mockImplementation(
      async (cb: (tx: typeof prismaObj) => Promise<unknown>) => cb(prismaObj)
    );

    const redisStore = new Map<string, string>();

    return {
      mockPrisma: prismaObj,
      mockRedis: {
        store: redisStore,
        get: vi.fn(async (key: string) => redisStore.get(key) ?? null),
        set: vi.fn(async (key: string, val: string) => {
          redisStore.set(key, val);
          return 'OK';
        }),
        del: vi.fn(async (...keys: string[]) => {
          keys.forEach((k) => redisStore.delete(k));
          return keys.length;
        }),
        incr: vi.fn(async () => 1),
        expire: vi.fn(async () => 1),
      },
      mockRequestCoach: {
        lock_chats: vi.fn(async () => ({
          readyornot: false,
          qual_score: 0.25,
          sugg: ['Add specific background context and your exact ask.'],
          suggtags: ['referral'],
        })),
      },
      mockSpamDetector: {
        deletespam: vi.fn(async () => ({
          flag: false,
          spamscore: 0,
          reason: [],
          checkflood: false,
        })),
      },
    };
  }
);

vi.mock('../../src/config/db', () => ({ default: mockPrisma }));
vi.mock('../../src/config/redis_ke_listeners', () => ({ default: mockRedis }));
vi.mock('../../src/ai/chatlocker', () => mockRequestCoach);
vi.mock('../../src/ai/spam_dhundh', () => mockSpamDetector);

import app from '../../src/router_ka_baap';
import { sign_token } from '../../src/utils/jwt';
import { coolkey } from '../../src/modules/requests/requests.khalnaayak';
import { run_sweep } from '../../src/jobs/kaatil';

const studentId = '11111111-1111-4111-8111-111111111111';
const alumnusId = '22222222-2222-4222-8222-222222222222';
const reqId = '33333333-3333-4333-8333-333333333333';

describe('Lock Chat & Request Rules', () => {
  const studentToken = sign_token({
    userId: studentId,
    role: user_daayitwa.student,
  });

  const alumniToken = sign_token({
    userId: alumnusId,
    role: user_daayitwa.guzrahuastudent,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.store.clear();
  });

  it('flags low-effort draft requests on precheck', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: studentId,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
    });
    mockPrisma.alumni_profile.findUnique.mockResolvedValueOnce({
      helpTags: ['Backend'],
      company: 'Google',
    });

    const res = await request(app)
      .post('/api/requests/precheck')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        toAlumnusId: alumnusId,
        type: requesttype.referral,
        note: 'hi sir pls refer',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.readyornot).toBe(false);
  });

  it('rejects duplicate pending Lock Chat request to same alumnus', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: studentId,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
    });
    mockPrisma.user.findFirst.mockResolvedValueOnce({
      id: alumnusId,
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.verified,
      isSuspended: false,
      alumniProfile: {
        availability: available_yesorno.open,
        monthlyCap: 5,
        monthlyAcceptedCount: 1,
      },
    });
    mockPrisma.request.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'pending-existing' });
    mockPrisma.report.findFirst.mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        toAlumnusId: alumnusId,
        type: requesttype.referral,
        note: 'I have 2 backend internships and built distributed APIs in Node.js for SDE-1 role.',
        tar_comp: 'Google',
        tar_role: 'SWE',
      });

    expect(res.status).toBe(409);
  });

  it('rejects request while 30-day cooldown is active in Redis', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: studentId,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
    });
    mockPrisma.user.findFirst.mockResolvedValueOnce({
      id: alumnusId,
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.verified,
      isSuspended: false,
      alumniProfile: {
        availability: available_yesorno.open,
        monthlyCap: 5,
        monthlyAcceptedCount: 0,
      },
    });
    mockPrisma.request.findFirst.mockResolvedValue(null);
    mockPrisma.report.findFirst.mockResolvedValueOnce(null);
    mockRedis.store.set(coolkey(studentId, alumnusId), '1');

    const res = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        toAlumnusId: alumnusId,
        type: requesttype.mock,
        note: 'Looking for a 30-minute DSA and backend system design mock interview before placements.',
      });

    expect(res.status).toBe(409);
  });

  it('allows alumnus to accept request and increments monthly count', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: alumnusId,
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT20CSE012',
      batch: 2024,
    });
    mockPrisma.request.findUnique.mockResolvedValueOnce({
      id: reqId,
      fromStudentId: studentId,
      toAlumnusId: alumnusId,
      type: requesttype.referral,
      status: requeststatus.pending,
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    });
    mockPrisma.alumni_profile.findUnique.mockResolvedValueOnce({
      userId: alumnusId,
      monthlyCap: 5,
      monthlyAcceptedCount: 1,
    });
    mockPrisma.alumni_profile.update.mockResolvedValueOnce({
      monthlyAcceptedCount: 2,
    });
    mockPrisma.request.update.mockResolvedValueOnce({
      id: reqId,
      status: requeststatus.accepted,
    });

    const res = await request(app)
      .patch(`/api/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${alumniToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(requeststatus.accepted);
    expect(mockPrisma.alumni_profile.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.activity.create).toHaveBeenCalledTimes(1);
  });

  it('sets 30-day cooldown when alumnus declines or expiry sweep runs', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: alumnusId,
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT20CSE012',
      batch: 2024,
    });
    mockPrisma.request.findUnique.mockResolvedValueOnce({
      id: reqId,
      fromStudentId: studentId,
      toAlumnusId: alumnusId,
      status: requeststatus.pending,
    });
    mockPrisma.request.update.mockResolvedValueOnce({
      id: reqId,
      status: requeststatus.declined,
    });

    const declineRes = await request(app)
      .patch(`/api/requests/${reqId}/decline`)
      .set('Authorization', `Bearer ${alumniToken}`);

    expect(declineRes.status).toBe(200);
    expect(mockRedis.store.get(coolkey(studentId, alumnusId))).toBe('1');

    mockRedis.store.clear();
    mockPrisma.request.findMany.mockResolvedValueOnce([
      {
        id: reqId,
        fromStudentId: studentId,
        toAlumnusId: alumnusId,
      },
    ]);

    const expiredCount = await run_sweep();
    expect(expiredCount).toBe(1);
    expect(mockRedis.store.get(coolkey(studentId, alumnusId))).toBe('1');
  });
});
