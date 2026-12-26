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
        upsert: vi.fn(),
        update: vi.fn(),
        create: vi.fn(),
      },
      block: {
        findFirst: vi.fn(),
      },
      request: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      activity: {
        create: vi.fn(),
        createMany: vi.fn(),
      },
      $executeRaw: vi.fn(),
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
        eval: vi.fn(async (_script: string, _numKeys: number, key: string) => {
          const next = Number(redisStore.get(key) || 0) + 1;
          redisStore.set(key, String(next));
          return next;
        }),
      },
      mockRequestCoach: {
        lock_chats: vi.fn(async () => ({
          readyornot: false,
          qual_score: 0.25,
          sugg: ['Add specific background context and your exact ask.'],
          suggtags: ['Open for Hiring'],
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
const reqId2 = '44444444-4444-4444-8444-444444444444';

describe('Lock Chat & Request Rules', () => {
  const studentToken = sign_token({
    userId: studentId,
    role: user_daayitwa.student,
    tv: 0,
  });

  const alumniToken = sign_token({
    userId: alumnusId,
    role: user_daayitwa.guzrahuastudent,
    tv: 0,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.store.clear();
  });

  it('rejects old request types and notes over 300 characters', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: studentId,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
      tokenVersion: 0,
    });

    const oldTypeRes = await request(app)
      .post('/api/requests/precheck')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        type: 'referral',
        note: 'Looking for help with a backend role.',
      });
    expect(oldTypeRes.status).toBe(400);

    const longNoteRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        toAlumnusId: alumnusId,
        type: 'Resume Reviews',
        note: 'a'.repeat(301),
      });
    expect(longNoteRes.status).toBe(400);
  });

  it('rate-limits AI precheck to 10 requests per hour per user', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: studentId,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
      tokenVersion: 0,
    });
    mockPrisma.alumni_profile.findUnique.mockResolvedValue({
      helpTags: ['Open for Hiring'],
      company: 'Google',
    });

    for (let i = 0; i < 10; i++) {
      const r = await request(app)
        .post('/api/requests/precheck')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          toAlumnusId: alumnusId,
          type: 'Open for Hiring',
          note: 'hi sir pls refer',
        });
      expect(r.status).toBe(200);
    }

    const eleventh = await request(app)
      .post('/api/requests/precheck')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        toAlumnusId: alumnusId,
        type: 'Open for Hiring',
        note: 'hi sir pls refer',
      });
    expect(eleventh.status).toBe(429);
  });

  it('enforces 30-day cooldown from the database even when Redis key is absent', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: studentId,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
      tokenVersion: 0,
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
    mockPrisma.block.findFirst.mockResolvedValueOnce(null);
    mockPrisma.request.findFirst
      .mockResolvedValueOnce(null) // pending
      .mockResolvedValueOnce(null) // accepted
      .mockResolvedValueOnce({ id: 'old-declined', status: requeststatus.declined }); // DB cooldown

    const res = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        toAlumnusId: alumnusId,
        type: 'Placement Preparation',
        note: 'Looking for a 30-minute DSA and backend system design mock interview.',
      });

    expect(res.status).toBe(409);
  });

  it('commits expired status instead of rolling back when accepting an expired request', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: alumnusId,
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT20CSE012',
      batch: 2024,
      tokenVersion: 0,
    });

    let committedStatus: requeststatus = requeststatus.pending;
    mockPrisma.$transaction.mockImplementationOnce(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => {
      const txCopy = {
        ...mockPrisma,
        request: {
          ...mockPrisma.request,
          updateMany: vi.fn(async (args: { data: { status: requeststatus }; where: { expiresAt?: unknown } }) => {
            if (args.where.expiresAt) return { count: 0 };
            committedStatus = args.data.status;
            return { count: 1 };
          }),
          findUnique: vi.fn(async () => ({
            id: reqId,
            fromStudentId: studentId,
            toAlumnusId: alumnusId,
            status: requeststatus.pending,
            expiresAt: new Date(Date.now() - 1000),
          })),
        },
      };
      // If cb throws, simulate DB rollback
      try {
        return await cb(txCopy as unknown as typeof mockPrisma);
      } catch (err) {
        committedStatus = requeststatus.pending;
        throw err;
      }
    });

    const res = await request(app)
      .patch(`/api/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${alumniToken}`);

    expect(res.status).toBe(400);
    // Crucial: transaction COMMITTED expired status instead of rolling back!
    expect(committedStatus).toBe(requeststatus.expired);
    expect(mockRedis.store.get(coolkey(studentId, alumnusId))).toBe('1');
  });

  it('parallel accept: enforces monthly cap atomically under concurrent calls', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: alumnusId,
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT20CSE012',
      batch: 2024,
      tokenVersion: 0,
    });

    let acceptedCount = 4;
    const monthlyCap = 5;

    mockPrisma.request.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.alumni_profile.upsert.mockResolvedValue({ userId: alumnusId });
    mockPrisma.$executeRaw.mockImplementation(async () => {
      if (acceptedCount < monthlyCap) {
        acceptedCount += 1;
        return 1;
      }
      return 0;
    });
    mockPrisma.request.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({
      id: where.id,
      fromStudentId: studentId,
      toAlumnusId: alumnusId,
      type: requesttype.resume_reviews,
      status: requeststatus.accepted,
      createdAt: new Date(Date.now() - 60 * 60 * 1000),
      expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    }));

    const [res1, res2] = await Promise.all([
      request(app)
        .patch(`/api/requests/${reqId}/accept`)
        .set('Authorization', `Bearer ${alumniToken}`),
      request(app)
        .patch(`/api/requests/${reqId2}/accept`)
        .set('Authorization', `Bearer ${alumniToken}`),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 400]);
    expect(acceptedCount).toBe(5);
  });

  it('sets 30-day cooldown on decline and expiry sweep', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: alumnusId,
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT20CSE012',
      batch: 2024,
      tokenVersion: 0,
    });
    mockPrisma.request.findUnique.mockResolvedValueOnce({
      id: reqId,
      fromStudentId: studentId,
      toAlumnusId: alumnusId,
      status: requeststatus.pending,
    });
    mockPrisma.request.update.mockResolvedValueOnce({
      id: reqId,
      type: requesttype.higher_studies,
      status: requeststatus.declined,
    });

    const declineRes = await request(app)
      .patch(`/api/requests/${reqId}/decline`)
      .set('Authorization', `Bearer ${alumniToken}`);

    expect(declineRes.status).toBe(200);
    expect(declineRes.body.data.type).toBe('Higher Studies');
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
