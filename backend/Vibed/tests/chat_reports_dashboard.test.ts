import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requeststatus, user_daayitwa, verify } from '@prisma/client';

const { mockPrisma, mockRedis } = vi.hoisted(() => {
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
      findMany: vi.fn(),
      count: vi.fn(),
      groupBy: vi.fn(),
      update: vi.fn(),
    },
    alumni_profile: {
      groupBy: vi.fn(),
      upsert: vi.fn(),
    },
    request: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
    },
    block: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
      delete: vi.fn(),
    },
    report: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    message_hist: {
      create: vi.fn(),
    },
    activity: {
      create: vi.fn(),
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
      eval: vi.fn(async (_script: string, _numKeys: number, key: string) => {
        const next = Number(redisStore.get(key) || 0) + 1;
        redisStore.set(key, String(next));
        return next;
      }),
    },
  };
});

vi.mock('../../src/config/db', () => ({ default: mockPrisma }));
vi.mock('../../src/config/redis_ke_listeners', () => ({ default: mockRedis }));

import app from '../../src/router_ka_baap';
import { parseCorsOrigins } from '../../src/config/env';
import { sign_token } from '../../src/utils/jwt';
import { registerchat } from '../../src/modules/chat/chat.gateway';
import { sendmess } from '../../src/modules/chat/chat.khalnaayak';
import { applyThreshold } from '../../src/modules/public/stat_fetcher';

const studentId = '11111111-1111-4111-8111-111111111111';
const alumnusId = '22222222-2222-4222-8222-222222222222';
const reqId = '33333333-3333-4333-8333-333333333333';

describe('Chat, Reports, Alumni Privacy & Dashboard Thresholds', () => {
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

  it('supports multiple CORS origins parsing', () => {
    expect(parseCorsOrigins('https://a.example.com, https://b.example.com')).toEqual([
      'https://a.example.com',
      'https://b.example.com',
    ]);
    expect(parseCorsOrigins('*')).toBe(true);
  });

  it('hides rollNo in alumni directory and forbids verified users from changing their name', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: studentId,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
      tokenVersion: 0,
    });
    mockPrisma.user.count.mockResolvedValueOnce(1);
    mockPrisma.user.findMany.mockResolvedValueOnce([
      {
        id: alumnusId,
        name: 'Rohan Deshmukh',
        batch: 2024,
        branch: 'CSE',
        alumniProfile: { company: 'Google', helpTags: ['Resume Reviews'] },
      },
    ]);

    const dirRes = await request(app)
      .get('/api/alumni')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(dirRes.status).toBe(200);
    expect(dirRes.body.data.items[0].rollNo).toBeUndefined();
    const selectArg = mockPrisma.user.findMany.mock.calls[0][0].select;
    expect(selectArg.rollNo).toBeUndefined();

    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: alumnusId,
        role: user_daayitwa.guzrahuastudent,
        verificationStatus: verify.verified,
        isSuspended: false,
        rollNo: 'BT20CSE012',
        batch: 2024,
        tokenVersion: 0,
      })
      .mockResolvedValueOnce({
        verificationStatus: verify.verified,
      });

    const renameRes = await request(app)
      .patch('/api/alumni/me/profile')
      .set('Authorization', `Bearer ${alumniToken}`)
      .send({ name: 'New Fake Name' });

    expect(renameRes.status).toBe(403);
  });

  it('allows mutual student<->alumni reporting, creates block, and supports unblock', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: studentId,
        role: user_daayitwa.student,
        verificationStatus: verify.verified,
        isSuspended: false,
        rollNo: 'BT23CSE001',
        batch: 2027,
        tokenVersion: 0,
      })
      .mockResolvedValueOnce({
        id: alumnusId,
        name: 'Alumnus',
        role: user_daayitwa.guzrahuastudent,
      });
    mockPrisma.request.findMany.mockResolvedValueOnce([{ id: reqId }]);
    mockPrisma.block.upsert.mockResolvedValueOnce({ id: 'blk-1' });
    mockPrisma.report.create.mockResolvedValueOnce({
      id: 'rep-1',
      reporterId: studentId,
      reportedUserId: alumnusId,
    });

    const repRes = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        reportedUserId: alumnusId,
        reason: 'Inappropriate message during chat.',
      });

    expect(repRes.status).toBe(201);
    expect(mockPrisma.block.upsert).toHaveBeenCalledTimes(1);

    // Unblock route removes the block
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: studentId,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
      tokenVersion: 0,
    });
    mockPrisma.block.findUnique.mockResolvedValueOnce({ id: 'blk-1' });
    mockPrisma.block.delete.mockResolvedValueOnce({ id: 'blk-1' });

    const unblockRes = await request(app)
      .delete(`/api/reports/blocks/${alumnusId}`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(unblockRes.status).toBe(200);
    expect(unblockRes.body.data.unblocked).toBe(true);
  });

  it('blocked user typing: denies chat:typing, leaves room, and does not emit', async () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const emitToRoom = vi.fn();
    const fakeSocket = {
      data: { userId: studentId, role: user_daayitwa.student },
      join: vi.fn(async () => undefined),
      leave: vi.fn(async () => undefined),
      to: vi.fn(() => ({ emit: emitToRoom })),
      disconnect: vi.fn(),
      on: vi.fn((event: string, fn: (...args: unknown[]) => unknown) => {
        handlers.set(event, fn);
      }),
    };

    let connHandler: ((socket: typeof fakeSocket) => void) | undefined;
    const fakeIo = {
      use: vi.fn(),
      to: vi.fn(() => ({ emit: vi.fn() })),
      in: vi.fn(() => ({ socketsLeave: vi.fn() })),
      on: vi.fn((event: string, fn: (socket: typeof fakeSocket) => void) => {
        if (event === 'connection') connHandler = fn;
      }),
    };

    registerchat(fakeIo as never);
    connHandler!(fakeSocket);

    mockPrisma.request.findUnique.mockResolvedValueOnce({
      id: reqId,
      fromStudentId: studentId,
      toAlumnusId: alumnusId,
      status: requeststatus.accepted,
      fromStudent: { id: studentId, isSuspended: false },
      toAlumnus: { id: alumnusId, isSuspended: false },
    });
    mockPrisma.block.findFirst.mockResolvedValueOnce({ id: 'blk-1' });

    const ack = vi.fn();
    const typingHandler = handlers.get('chat:typing')!;
    await typingHandler({ requestId: reqId, isTyping: true }, ack);

    expect(fakeSocket.leave).toHaveBeenCalledWith(`chat:${reqId}`);
    expect(emitToRoom).not.toHaveBeenCalled();
    expect(ack).toHaveBeenCalledWith(
      expect.objectContaining({ ok: false })
    );
  });

  it('enforces shared 30/min per-user message rate limit in sendmess', async () => {
    mockPrisma.request.findUnique.mockResolvedValue({
      id: reqId,
      fromStudentId: studentId,
      toAlumnusId: alumnusId,
      status: requeststatus.accepted,
      fromStudent: { id: studentId, isSuspended: false },
      toAlumnus: { id: alumnusId, isSuspended: false },
    });
    mockPrisma.block.findFirst.mockResolvedValue(null);
    mockPrisma.message_hist.create.mockResolvedValue({
      id: 'm-1',
      requestId: reqId,
      senderId: studentId,
      body: 'hi',
      createdAt: new Date(),
    });
    mockPrisma.request.update.mockResolvedValue({ id: reqId });

    for (let i = 0; i < 30; i++) {
      await sendmess(studentId, reqId, `msg ${i}`);
    }

    await expect(sendmess(studentId, reqId, 'msg 31')).rejects.toThrow(
      /30 messages per minute/i
    );
  });

  it('dashboard threshold: hides groups < 5, combines into Others, hides Others if < 5', async () => {
    expect(
      applyThreshold(
        [
          { label: 'Google', count: 6 },
          { label: 'StartupA', count: 2 },
          { label: 'StartupB', count: 2 },
        ],
        'company'
      )
    ).toEqual([{ company: 'Google', count: 6 }]);

    expect(
      applyThreshold(
        [
          { label: 'Google', count: 6 },
          { label: 'StartupA', count: 3 },
          { label: 'StartupB', count: 2 },
        ],
        'company'
      )
    ).toEqual([
      { company: 'Google', count: 6 },
      { company: 'Others', count: 5 },
    ]);

    mockPrisma.user.count.mockResolvedValueOnce(15);
    mockPrisma.user.groupBy.mockResolvedValueOnce([
      { batch: 2024, _count: { id: 8 } },
      { batch: 2023, _count: { id: 3 } },
      { batch: 2022, _count: { id: 3 } },
    ]);
    mockPrisma.alumni_profile.groupBy
      .mockResolvedValueOnce([
        { company: 'Google', _count: { company: 5 } },
        { company: 'SmallCo', _count: { company: 2 } },
      ])
      .mockResolvedValueOnce([
        { city: 'Bengaluru', _count: { city: 7 } },
        { city: 'Pune', _count: { city: 2 } },
        { city: 'Mumbai', _count: { city: 3 } },
      ])
      .mockResolvedValueOnce([
        { higherStudies: 'MS CS', _count: { higherStudies: 2 } },
      ]);

    const res = await request(app).get('/api/public/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.data.batch_count).toEqual([
      { batch: 2024, count: 8 },
      { batch: 'Others', count: 6 },
    ]);
    expect(res.body.data.top_comp).toEqual([{ company: 'Google', count: 5 }]);
    expect(res.body.data.city_breakdown).toEqual([
      { city: 'Bengaluru', count: 7 },
      { city: 'Others', count: 5 },
    ]);
    expect(res.body.data.high_study_breakdown).toEqual([]);
  });
});
