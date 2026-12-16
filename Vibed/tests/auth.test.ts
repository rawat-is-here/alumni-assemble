import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { user_daayitwa, verify } from '@prisma/client';

const { mockPrisma, mockRedis, mockEmail, mockSms, mockStorage, mockOAuth, mockAi } =
  vi.hoisted(() => {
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
        create: vi.fn(),
        update: vi.fn(),
      },
      recordimp: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
      },
      alumni_profile: {
        upsert: vi.fn(),
      },
      submission_onboard: {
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
        incr: vi.fn(async () => 1),
        expire: vi.fn(async () => 1),
        ttl: vi.fn(async () => 300),
        keys: vi.fn(async () => []),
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
      mockSms: {
        sendotpmess: vi.fn(async () => undefined),
      },
      mockStorage: {
        upload_doc: vi.fn(async () => 'verifications/user-1/doc.pdf'),
      },
      mockOAuth: {
        geturlauth: vi.fn(() => 'https://accounts.google.com/o/oauth2/v2/auth'),
        getlinkedurl: vi.fn(() => 'https://www.linkedin.com/oauth/v2/authorization'),
        verifycode: vi.fn(),
        verifylinkcode: vi.fn(),
      },
      mockAi: {
        analyzedoc: vi.fn(async () => ({
          status: 'analyzed',
          extractd: {
            fullName: 'Kabir Mehta',
            rollNo: 'BT21CSE033',
            institute: 'IIIT Nagpur',
            degree: 'B.Tech',
            year: 2025,
            confidence: 0.95,
          },
          namematch: true,
          rollmatch: true,
          insmatch: true,
          problems: [],
        })),
      },
    };
  });

vi.mock('../../src/config/db', () => ({ default: mockPrisma }));
vi.mock('../../src/config/redis_ke_listeners', () => ({ default: mockRedis }));
vi.mock('../../src/services/email.service', () => mockEmail);
vi.mock('../../src/services/sms.service', () => mockSms);
vi.mock('../../src/services/storage.service', () => mockStorage);
vi.mock('../../src/services/oauth.service', () => mockOAuth);
vi.mock('../../src/ai/checker.ai', () => mockAi);

import app from '../../src/router_ka_baap';
import { sign_token } from '../../src/utils/jwt';
import { storeotp } from '../../src/utils/otp';

describe('Auth & Verification Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.store.clear();
  });

  it('rejects non-college email on student OTP request', async () => {
    const res = await request(app)
      .post('/api/auth/student/send-otp')
      .send({ email: 'student@gmail.com' });

    expect(res.status).toBe(400);
    expect(mockEmail.sendotpmail).not.toHaveBeenCalled();
  });

  it('sends and verifies student college email OTP', async () => {
    const sendRes = await request(app)
      .post('/api/auth/student/send-otp')
      .send({ email: 'bt23cse001@iiitn.ac.in' });

    expect(sendRes.status).toBe(200);
    expect(mockEmail.sendotpmail).toHaveBeenCalledTimes(1);

    const sentOtp = mockEmail.sendotpmail.mock.calls[0][1] as string;
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.user.create.mockResolvedValueOnce({
      id: 'stu-1',
      name: 'BT23CSE001',
      rollNo: 'BT23CSE001',
      batch: 2027,
      branch: 'CSE',
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      graduationCheckoutDone: false,
    });

    const verifyRes = await request(app)
      .post('/api/auth/student/verify-otp')
      .send({ email: 'bt23cse001@iiitn.ac.in', otp: sentOtp });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.accessToken).toBeTruthy();
    expect(verifyRes.body.data.user.role).toBe(user_daayitwa.student);
  });

  it('returns masked contacts when alumnus is found in recordimp', async () => {
    mockPrisma.recordimp.findUnique.mockResolvedValueOnce({
      id: '11111111-1111-4111-8111-111111111111',
      rollNo: 'BT20CSE012',
      name: 'Rohan Deshmukh',
      batch: 2024,
      branch: 'CSE',
      cmail: 'rohan.deshmukh@gmail.com',
      cphone: '+919876543210',
    });

    const res = await request(app)
      .post('/api/auth/alumni/lookup')
      .send({ rollNo: 'BT20CSE012' });

    expect(res.status).toBe(200);
    expect(res.body.data.found).toBe(true);
    expect(res.body.data.maskedEmail).toBe('r*****h@gmail.com');
    expect(res.body.data.maskedPhone).toBe('*********3210');
  });

  it('submits fallback transcript and LinkedIn profile to admin queue', async () => {
    mockOAuth.verifylinkcode.mockResolvedValueOnce({
      prov: 'linkedin',
      provid: 'li-123',
      name: 'Kabir Mehta',
      email: 'kabir@example.com',
      purl: 'https://www.linkedin.com/in/kabir-mehta',
    });
    mockPrisma.user.findFirst.mockResolvedValueOnce(null);
    mockPrisma.user.create.mockResolvedValueOnce({
      id: 'alum-pending-1',
      name: 'Kabir Mehta',
      rollNo: 'BT21CSE033',
      batch: 2025,
      branch: 'CSE',
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.pending,
      graduationCheckoutDone: false,
    });
    mockPrisma.recordimp.findUnique.mockResolvedValueOnce(null);
    mockPrisma.submission_onboard.create.mockResolvedValueOnce({
      id: 'sub-1',
      status: verify.pending,
    });

    const res = await request(app)
      .post('/api/auth/alumni/fallback-submit')
      .field('linkedinCode', 'code-xyz')
      .field('rollNo', 'BT21CSE033')
      .field('batch', '2025')
      .attach('document', Buffer.from('fake-pdf-bytes'), {
        filename: 'transcript.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe(verify.pending);
    expect(mockStorage.upload_doc).toHaveBeenCalledTimes(1);
    expect(mockAi.analyzedoc).toHaveBeenCalledTimes(1);
  });

  it('completes graduation checkout when both OTPs are valid', async () => {
    const token = sign_token({
      userId: 'stu-1',
      role: user_daayitwa.student,
    });

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-1',
      role: user_daayitwa.student,
      verificationStatus: verify.verified,
      isSuspended: false,
      rollNo: 'BT23CSE001',
      batch: 2027,
    });

    await storeotp('grad_email', 'stu-1:personal@gmail.com', '123456');
    await storeotp('grad_phone', 'stu-1:+919876543210', '654321');

    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'stu-1',
      personalEmail: 'personal@gmail.com',
      phone: '+919876543210',
      graduationCheckoutDone: true,
    });
    mockPrisma.alumni_profile.upsert.mockResolvedValueOnce({ id: 'prof-1' });

    const res = await request(app)
      .post('/api/auth/graduation-checkout/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        personalEmail: 'personal@gmail.com',
        emailOtp: '123456',
        phone: '+919876543210',
        phoneOtp: '654321',
        company: 'Atlassian',
        city: 'Bengaluru',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.graduationCheckoutDone).toBe(true);
  });
});
