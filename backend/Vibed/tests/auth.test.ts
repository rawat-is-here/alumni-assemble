import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { user_daayitwa, verify } from '@prisma/client';

const { mockPrisma, mockRedis, mockEmail, mockStorage, mockOAuth } = vi.hoisted(
  () => {
    process.env.nodeenv = 'test';
    process.env.port = '5000';
    process.env.databaseurl = 'postgresql://postgres:postgres@localhost:5432/test';
    process.env.redisurl = 'redis://localhost:6379';
    process.env.jwtaccesssecret = 'test-access-secret-123456';
    process.env.jwtrefreshsecret = 'test-refresh-secret-123456';
    process.env.collegeemaildomain = 'iiitn.ac.in';
    process.env.ADMIN_EMAIL = 'admin@iiitn.ac.in';

    const prismaObj = {
      user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      alumni_profile: {
        upsert: vi.fn(),
      },
      submission_onboard: {
        findFirst: vi.fn(),
        create: vi.fn(),
      },
      $transaction: vi.fn(),
    };
    prismaObj.$transaction.mockImplementation(
      async (cb: (tx: typeof prismaObj) => Promise<unknown>) => cb(prismaObj)
    );

    const redisStore = new Map<string, string>();

    const evalMock = vi.fn(
      async (script: string, _numKeys: number, key: string, ...args: string[]) => {
        if (script.includes('INCR')) {
          const next = Number(redisStore.get(key) || 0) + 1;
          redisStore.set(key, String(next));
          return next;
        }
        if (script.includes('cjson.decode')) {
          const raw = redisStore.get(key);
          if (!raw) return 'EXPIRED';
          const data = JSON.parse(raw) as { hash: string; attempts: number };
          const [providedHash, maxAttemptsRaw] = args;
          if (data.hash === providedHash) {
            redisStore.delete(key);
            return 'OK';
          }
          const nextAttempts = (data.attempts || 0) + 1;
          if (nextAttempts >= Number(maxAttemptsRaw)) {
            redisStore.delete(key);
            return 'LOCKED';
          }
          redisStore.set(
            key,
            JSON.stringify({ hash: data.hash, attempts: nextAttempts })
          );
          return 'INVALID';
        }
        // CONSUME_OAUTH_STATE_LUA
        const val = redisStore.get(key) ?? null;
        if (val !== null) redisStore.delete(key);
        return val;
      }
    );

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
        keys: vi.fn(async (pattern: string) => {
          const prefix = pattern.replace(/\*$/, '');
          return Array.from(redisStore.keys()).filter((k) =>
            k.startsWith(prefix)
          );
        }),
        eval: evalMock,
      },
      mockEmail: {
        sendotpmail: vi.fn(
          async (_to: string, _otp: string, _purpose: string) => undefined
        ),
        send_rawat_wala_email: vi.fn(
          async (_to: string, _approved: boolean, _reason?: string | null) =>
            undefined
        ),
      },
      mockStorage: {
        upload_doc: vi.fn(async () => 'verifications/user-1/doc.pdf'),
      },
      mockOAuth: {
        getlinkedurl: vi.fn(
          (state: string) =>
            `https://www.linkedin.com/oauth/v2/authorization?state=${state}`
        ),
        verifylinkcode: vi.fn(),
      },
    };
  }
);

vi.mock('../../src/config/db', () => ({ default: mockPrisma }));
vi.mock('../../src/config/redis_ke_listeners', () => ({ default: mockRedis }));
vi.mock('../../src/services/email.service', () => mockEmail);
vi.mock('../../src/services/storage.service', () => mockStorage);
vi.mock('../../src/services/oauth.service', () => mockOAuth);

import app from '../../src/router_ka_baap';
import { sign_token } from '../../src/utils/jwt';
import { hashPassword } from '../../src/utils/password';
import { storeotp } from '../../src/utils/otp';

describe('Auth & Verification Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.store.clear();
  });

  it('rejects non-college and non-roll-number college emails on student OTP request', async () => {
    const r1 = await request(app)
      .post('/api/auth/student/send-otp')
      .send({ email: 'student@gmail.com' });
    expect(r1.status).toBe(400);

    const r2 = await request(app)
      .post('/api/auth/student/send-otp')
      .send({ email: 'dean@iiitn.ac.in' });
    expect(r2.status).toBe(400);

    expect(mockEmail.sendotpmail).not.toHaveBeenCalled();
  });

  it('completes student signup with roll-number OTP, name, and password (no personal email)', async () => {
    const sendRes = await request(app)
      .post('/api/auth/student/send-otp')
      .send({ email: 'bt23cse001@iiitn.ac.in' });

    expect(sendRes.status).toBe(200);
    const sentOtp = mockEmail.sendotpmail.mock.calls[0][1] as string;

    // Rejects personalEmail at signup due to strict schema
    const badRes = await request(app)
      .post('/api/auth/student/verify-otp')
      .send({
        email: 'bt23cse001@iiitn.ac.in',
        otp: sentOtp,
        name: 'Aarav Sharma',
        password: 'StrongPassword1',
        personalEmail: 'sneaky@gmail.com',
      });
    expect(badRes.status).toBe(400);

    mockPrisma.user.findFirst.mockResolvedValueOnce(null);
    mockPrisma.user.create.mockResolvedValueOnce({
      id: 'stu-1',
      name: 'Aarav Sharma',
      rollNo: 'BT23CSE001',
      batch: 2027,
      branch: 'CSE',
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      tokenVersion: 0,
    });

    const verifyRes = await request(app)
      .post('/api/auth/student/verify-otp')
      .send({
        email: 'bt23cse001@iiitn.ac.in',
        otp: sentOtp,
        name: 'Aarav Sharma',
        password: 'StrongPassword1',
      });

    expect(verifyRes.status).toBe(201);
    expect(verifyRes.body.data.accessToken).toBeTruthy();
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          personalEmail: null,
          backupEmailVerified: false,
          role: user_daayitwa.student,
        }),
      })
    );
  });

  it('prevents account takeover: duplicate student signup returns 409', async () => {
    await storeotp('student_signup', 'bt23cse001@iiitn.ac.in', '123456');
    mockPrisma.user.findFirst.mockResolvedValueOnce({
      id: 'existing-stu',
      rollNo: 'BT23CSE001',
    });

    const res = await request(app)
      .post('/api/auth/student/verify-otp')
      .send({
        email: 'bt23cse001@iiitn.ac.in',
        otp: '123456',
        name: 'Attacker Name',
        password: 'Password123',
      });

    expect(res.status).toBe(409);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('prevents account takeover: older alumni claiming existing rollNo creates new pending account with rollNo=null', async () => {
    await storeotp('alumni_signup', 'attacker@gmail.com', '654321');
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.user.create.mockResolvedValueOnce({
      id: 'pending-alum-1',
      name: 'Claimant User',
      rollNo: null,
      batch: 2024,
      branch: 'CSE',
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.pending,
      tokenVersion: 0,
    });
    mockPrisma.submission_onboard.create.mockResolvedValueOnce({
      id: 'sub-claim-1',
      status: verify.pending,
    });

    const res = await request(app)
      .post('/api/auth/alumni/register')
      .field('email', 'attacker@gmail.com')
      .field('otp', '654321')
      .field('password', 'ValidPass123')
      .field('name', 'Claimant User')
      .field('rollNo', 'BT23CSE001')
      .field('batch', '2024')
      .field('branch', 'CSE')
      .attach('document', Buffer.from('fake-degree'), {
        filename: 'degree.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe(verify.pending);
    expect(res.body.data.user.rollNo).toBeNull();
    expect(res.body.data.claimedRollNo).toBe('BT23CSE001');
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          rollNo: null,
          verificationStatus: verify.pending,
          role: user_daayitwa.guzrahuastudent,
        }),
      })
    );
    expect(mockPrisma.submission_onboard.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          claimedRollNo: 'BT23CSE001',
          submissionType: 'alumni_signup',
        }),
      })
    );
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('locks out login after 8 failed password attempts per account+IP for 15 minutes', async () => {
    const pwHash = await hashPassword('CorrectPass1!');
    const userRecord = {
      id: 'stu-lock-1',
      name: 'Lock Test',
      rollNo: 'BT23CSE099',
      batch: 2027,
      branch: 'CSE',
      collegeEmail: 'bt23cse099@iiitn.ac.in',
      passwordHash: pwHash,
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      tokenVersion: 0,
    };

    mockPrisma.user.findUnique.mockResolvedValue(userRecord);

    for (let i = 1; i <= 7; i++) {
      const r = await request(app)
        .post('/api/auth/login')
        .send({ identifier: 'BT23CSE099', password: 'WrongPassword!' });
      expect(r.status).toBe(401);
    }

    // 8th failure triggers lockout (429)
    const eighth = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'BT23CSE099', password: 'WrongPassword!' });
    expect(eighth.status).toBe(429);

    // Even correct password is blocked while locked out
    const blockedGood = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'BT23CSE099', password: 'CorrectPass1!' });
    expect(blockedGood.status).toBe(429);
  }, 15000);

  it('does not reveal account existence on forgot-password and revokes sessions on reset', async () => {
    mockPrisma.user.findFirst.mockResolvedValueOnce(null);
    const missingRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: 'nobody@iiitn.ac.in' });
    expect(missingRes.status).toBe(200);
    expect(mockEmail.sendotpmail).not.toHaveBeenCalled();

    const userObj = {
      id: 'stu-reset-1',
      collegeEmail: 'bt23cse002@iiitn.ac.in',
      personalEmail: null,
      backupEmailVerified: false,
      passwordHash: 'oldhash',
      role: user_daayitwa.student,
      isSuspended: false,
    };
    mockPrisma.user.findFirst.mockResolvedValueOnce(userObj);
    const foundRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ identifier: 'bt23cse002@iiitn.ac.in' });
    expect(foundRes.status).toBe(200);
    expect(foundRes.body.data.message).toBe(missingRes.body.data.message);
    expect(mockEmail.sendotpmail).toHaveBeenCalledTimes(1);

    const otp = mockEmail.sendotpmail.mock.calls[0][1] as string;
    mockPrisma.user.findFirst.mockResolvedValueOnce(userObj);
    mockPrisma.user.update.mockResolvedValueOnce({ id: userObj.id });

    const resetRes = await request(app)
      .post('/api/auth/reset-password')
      .send({
        identifier: 'bt23cse002@iiitn.ac.in',
        otp,
        newPassword: 'NewStrongPassword9!',
      });
    expect(resetRes.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tokenVersion: { increment: 1 },
        }),
      })
    );
  });

  it('requires valid server-checked OAuth state and linkedin.com/in/ URL to link LinkedIn (no role change)', async () => {
    const token = sign_token({
      userId: 'stu-li-1',
      role: user_daayitwa.student,
      tv: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-li-1',
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE010',
      batch: 2027,
      tokenVersion: 0,
    });

    // Forged state fails
    const badState = await request(app)
      .post('/api/auth/oauth/link')
      .set('Authorization', `Bearer ${token}`)
      .send({
        code: 'oauth-code',
        state: 'forged-state-1234567890',
        linkedinUrl: 'https://www.linkedin.com/in/aarav-sharma',
      });
    expect(badState.status).toBe(401);

    // Get server-issued state
    const urlRes = await request(app)
      .get('/api/auth/oauth/linkedin/url')
      .set('Authorization', `Bearer ${token}`);
    expect(urlRes.status).toBe(200);
    const serverState = urlRes.body.data.state as string;

    // Invalid LinkedIn URL rejected
    const badUrl = await request(app)
      .post('/api/auth/oauth/link')
      .set('Authorization', `Bearer ${token}`)
      .send({
        code: 'oauth-code',
        state: serverState,
        linkedinUrl: 'https://linkedin.com/company/fake',
      });
    expect(badUrl.status).toBe(400);

    // Valid link succeeds without changing role or verificationStatus
    mockOAuth.verifylinkcode.mockResolvedValueOnce({
      prov: 'linkedin',
      provid: 'li-sub-1',
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
      purl: 'https://www.linkedin.com/in/aarav-sharma',
    });
    mockPrisma.user.findFirst.mockResolvedValueOnce(null);
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'stu-li-1',
      role: user_daayitwa.student,
    });

    const okRes = await request(app)
      .post('/api/auth/oauth/link')
      .set('Authorization', `Bearer ${token}`)
      .send({
        code: 'oauth-code',
        state: serverState,
        linkedinUrl: 'https://www.linkedin.com/in/aarav-sharma',
      });
    expect(okRes.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: 'stu-li-1' },
      data: { linkedinId: 'li-sub-1' },
    });
  });

  it('keeps student as verified student on graduation degree upload', async () => {
    const token = sign_token({
      userId: 'stu-grad-1',
      role: user_daayitwa.student,
      tv: 0,
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-grad-1',
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT22CSE001',
      batch: 2026,
      tokenVersion: 0,
    });
    mockPrisma.submission_onboard.findFirst.mockResolvedValueOnce(null);
    mockPrisma.submission_onboard.create.mockResolvedValueOnce({
      id: 'grad-sub-1',
      status: verify.pending,
    });

    const res = await request(app)
      .post('/api/auth/student/graduation-submit')
      .set('Authorization', `Bearer ${token}`)
      .attach('document', Buffer.from('fake-degree-pdf'), {
        filename: 'degree.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe(user_daayitwa.student);
    expect(res.body.data.verificationStatus).toBe(verify.verified);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('enforces atomic OTP attempt limit (max 5)', async () => {
    await storeotp('student_signup', 'bt23cse777@iiitn.ac.in', '111222');

    for (let i = 1; i <= 4; i++) {
      const r = await request(app)
        .post('/api/auth/student/verify-otp')
        .send({
          email: 'bt23cse777@iiitn.ac.in',
          otp: '000000',
          name: 'Test User',
          password: 'Password123',
        });
      expect(r.status).toBe(401);
    }

    const fifth = await request(app)
      .post('/api/auth/student/verify-otp')
      .send({
        email: 'bt23cse777@iiitn.ac.in',
        otp: '000000',
        name: 'Test User',
        password: 'Password123',
      });
    expect(fifth.status).toBe(429);
  });
});
