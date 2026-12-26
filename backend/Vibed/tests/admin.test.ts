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
  process.env.collegeemaildomain = 'iiitn.ac.in';

  const prismaObj = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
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
    message_hist: {
      findMany: vi.fn(),
    },
    block: {
      delete: vi.fn(),
      deleteMany: vi.fn(),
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
      eval: vi.fn(async () => 1),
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
const reportId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const reqId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

describe('Admin Routes', () => {
  const adminToken = sign_token({
    userId: adminId,
    role: user_daayitwa.admin,
    tv: 0,
  });

  const studentToken = sign_token({
    userId: studentId,
    role: user_daayitwa.student,
    tv: 0,
  });

  const mockAdminAuth = () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: adminId,
      role: user_daayitwa.admin,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: null,
      batch: null,
      tokenVersion: 0,
    });
  };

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
      tokenVersion: 0,
    });

    const res = await request(app)
      .get('/api/admin/verifications')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(403);
  });

  it('rejected degree: student stays verified student and can upload again', async () => {
    mockAdminAuth();
    mockPrisma.submission_onboard.findUnique.mockResolvedValueOnce({
      id: subId,
      userId: studentId,
      dockey: 'verifications/stu/degree.pdf',
      linkedinurl: null,
      claimedRollNo: null,
      submissionType: 'graduation',
      status: verify.pending,
      user: {
        id: studentId,
        role: user_daayitwa.student,
        collegeEmail: 'bt22cse001@iiitn.ac.in',
        personalEmail: null,
      },
    });
    mockPrisma.submission_onboard.update.mockResolvedValueOnce({
      id: subId,
      status: verify.rejected,
      rejectionReason: 'Blurry scan',
    });

    const res = await request(app)
      .patch(`/api/admin/verifications/${subId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: verify.rejected, rejectionReason: 'Blurry scan' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(verify.rejected);
    // Crucial: student user record is NOT demoted or turned into alumnus
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('approving graduation promotes the same student account to verified alumnus', async () => {
    mockAdminAuth();
    mockPrisma.submission_onboard.findUnique.mockResolvedValueOnce({
      id: subId,
      userId: studentId,
      dockey: 'verifications/stu/degree.pdf',
      linkedinurl: 'https://www.linkedin.com/in/student-grad',
      claimedRollNo: null,
      submissionType: 'graduation',
      status: verify.pending,
      user: {
        id: studentId,
        role: user_daayitwa.student,
        collegeEmail: 'bt22cse001@iiitn.ac.in',
        personalEmail: null,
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
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: studentId },
      data: {
        verificationStatus: verify.verified,
        role: user_daayitwa.guzrahuastudent,
      },
    });
  });

  it('refuses older-alumni approval if another account already holds claimedRollNo', async () => {
    mockAdminAuth();
    mockPrisma.submission_onboard.findUnique.mockResolvedValueOnce({
      id: subId,
      userId: 'pending-alum-1',
      dockey: 'verifications/alum/id.pdf',
      linkedinurl: null,
      claimedRollNo: 'BT23CSE001',
      submissionType: 'alumni_signup',
      status: verify.pending,
      user: {
        id: 'pending-alum-1',
        role: user_daayitwa.guzrahuastudent,
        collegeEmail: null,
        personalEmail: 'attacker@gmail.com',
      },
    });
    mockPrisma.user.findFirst.mockResolvedValueOnce({
      id: studentId,
    });

    const res = await request(app)
      .patch(`/api/admin/verifications/${subId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: verify.verified });

    expect(res.status).toBe(409);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('lets admin read reported chat when open or resolved and logs which admin opened it', async () => {
    mockAdminAuth();
    mockPrisma.report.findUnique.mockResolvedValueOnce({
      id: reportId,
      requestId: reqId,
      reporterId: 'alum-1',
      reportedUserId: studentId,
      status: reportkahaal.open,
    });
    mockPrisma.message_hist.findMany.mockResolvedValueOnce([
      {
        id: 'msg-1',
        requestId: reqId,
        senderId: studentId,
        body: 'Reported message',
        createdAt: new Date(),
      },
    ]);

    const res = await request(app)
      .get(`/api/admin/reports/${reportId}/chat`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.messages).toHaveLength(1);
    expect(mockPrisma.activity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: adminId,
        eventType: 'admin_report_chat_viewed',
        metadataJson: expect.objectContaining({
          reportId,
          requestId: reqId,
        }),
      }),
    });
  });

  it('dismissing a report leaves the block in place', async () => {
    mockAdminAuth();
    mockPrisma.report.findUnique.mockResolvedValueOnce({
      id: reportId,
      reportedUserId: studentId,
      requestId: reqId,
      status: reportkahaal.open,
    });
    mockPrisma.report.update.mockResolvedValueOnce({
      id: reportId,
      status: reportkahaal.dismissed,
    });

    const res = await request(app)
      .patch(`/api/admin/reports/${reportId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: reportkahaal.dismissed });

    expect(res.status).toBe(200);
    expect(mockPrisma.block.delete).not.toHaveBeenCalled();
    expect(mockPrisma.block.deleteMany).not.toHaveBeenCalled();
  });

  it('admin recovery route sets verified backup email and revokes sessions', async () => {
    mockAdminAuth();
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: studentId,
      role: user_daayitwa.guzrahuastudent,
    });
    mockPrisma.user.findFirst.mockResolvedValueOnce(null);
    mockPrisma.user.update.mockResolvedValueOnce({
      id: studentId,
      name: 'Alumni User',
      personalEmail: 'newbackup@gmail.com',
      backupEmailVerified: true,
    });

    const res = await request(app)
      .patch(`/api/admin/users/${studentId}/backup-email`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        backupEmail: 'newbackup@gmail.com',
        reason: 'Verified identity offline via registrar',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.backupEmailVerified).toBe(true);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          personalEmail: 'newbackup@gmail.com',
          backupEmailVerified: true,
          tokenVersion: { increment: 1 },
        }),
      })
    );
    expect(mockRedis.del).toHaveBeenCalledTimes(1);
  });

  it('suspends a user, bumps tokenVersion, and revokes refresh tokens', async () => {
    mockAdminAuth();
    mockPrisma.user.findUnique.mockResolvedValueOnce({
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
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isSuspended: true,
          tokenVersion: { increment: 1 },
        }),
      })
    );
    expect(mockRedis.del).toHaveBeenCalledTimes(1);
  });
});
