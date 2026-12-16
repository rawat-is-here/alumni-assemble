import { Prisma, user_daayitwa, verify } from '@prisma/client';
import prisma from '../../config/db';
import env from '../../config/env';
import {
  refresh_token,
  revoke_token,
  rotate_token,
  sign_token,
} from '../../utils/jwt';
import { genotp, storeotp, verifyotp } from '../../utils/otp';
import { maskrecord } from '../../utils/mask';
import {
  bad_error,
  conflict_error,
  forb_erorr,
  notf_error,
  unauth_error,
} from '../../utils/errors';
import { sendotpmail } from '../../services/email.service';
import { sendotpmess } from '../../services/sms.service';
import { upload_doc } from '../../services/storage.service';
import {
  getlinkedurl,
  geturlauth,
  verifycode,
  verifylinkcode,
} from '../../services/oauth.service';
import { analyzedoc } from '../../ai/checker.ai';

const issue_token = async (userRecord: {
  id: string;
  name: string;
  rollNo: string | null;
  batch: number | null;
  branch: string | null;
  role: user_daayitwa;
  verificationStatus: verify;
  graduationCheckoutDone: boolean;
}) => {
  const accessToken = sign_token({
    userId: userRecord.id,
    role: userRecord.role,
  });
  const refreshToken = await refresh_token({
    userId: userRecord.id,
    role: userRecord.role,
  });

  return {
    accessToken,
    refreshToken,
    user: {
      id: userRecord.id,
      name: userRecord.name,
      rollNo: userRecord.rollNo,
      batch: userRecord.batch,
      branch: userRecord.branch,
      role: userRecord.role,
      verificationStatus: userRecord.verificationStatus,
      graduationCheckoutDone: userRecord.graduationCheckoutDone,
    },
  };
};

const extractrollbatch = (
  email: string
): { rollNo: string | null; batch: number | null; branch: string | null } => {
  const local = email.split('@')[0] || '';
  const match = /^([a-z]{2})(\d{2})([a-z]{2,4})(\d{2,4})$/i.exec(local);
  if (!match) {
    return { rollNo: null, batch: null, branch: null };
  }
  const admissionYear = 2000 + Number(match[2]);
  return {
    rollNo: local.toUpperCase(),
    batch: admissionYear + 4,
    branch: match[3].toUpperCase(),
  };
};

const studetotp = async (input: { email: string }) => {
  const email = input.email.trim().toLowerCase();
  const allowedDomain = env.collegeemaildomain.toLowerCase();

  if (!email.endsWith(`@${allowedDomain}`)) {
    throw new bad_error(`Please use your @${allowedDomain} college email`);
  }

  const otp = genotp();
  await storeotp('student_login', email, otp);
  await sendotpmail(email, otp, 'student email verification');

  return { sent: true, email };
};

const studentverifyotp = async (input: {
  email: string;
  otp: string;
  name?: string;
}) => {
  const email = input.email.trim().toLowerCase();
  const isValid = await verifyotp('student_login', email, input.otp);
  if (!isValid) {
    throw new unauth_error('Invalid OTP');
  }

  const existing = await prisma.user.findUnique({
    where: { collegeEmail: email },
  });

  if (existing?.isSuspended) {
    throw new forb_erorr('Account is suspended');
  }

  let savedUser;
  if (existing) {
    savedUser = await prisma.user.update({
      where: { id: existing.id },
      data: {
        verificationStatus: verify.verified,
        ...(input.name?.trim() ? { name: input.name.trim() } : {}),
      },
    });
  } else {
    const extracted = extractrollbatch(email);
    const defaultName =
      input.name?.trim() || extracted.rollNo || email.split('@')[0];
    savedUser = await prisma.user.create({
      data: {
        name: defaultName,
        rollNo: extracted.rollNo,
        batch: extracted.batch,
        branch: extracted.branch,
        collegeEmail: email,
        role: user_daayitwa.student,
        verificationStatus: verify.verified,
      },
    });
  }

  return issue_token(savedUser);
};

const alumnisearch = async (input: {
  collegeEmail?: string;
  rollNo?: string;
  name?: string;
  batch?: number;
}) => {
  const derivedRoll =
    input.rollNo?.trim().toUpperCase() ||
    (input.collegeEmail?.includes('@')
      ? input.collegeEmail.split('@')[0].trim().toUpperCase()
      : undefined);

  let record = null;
  if (derivedRoll) {
    record = await prisma.recordimp.findUnique({
      where: { rollNo: derivedRoll },
    });
  }

  if (!record && input.name && input.batch) {
    record = await prisma.recordimp.findFirst({
      where: {
        batch: input.batch,
        name: {
          equals: input.name.trim(),
          mode: 'insensitive',
        },
      },
    });
  }

  if (!record || (!record.cmail && !record.cphone)) {
    return {
      found: false,
      useFallback: true,
      recordId: null,
      maskedEmail: null,
      maskedPhone: null,
    };
  }

  const masked = maskrecord({ cmail: record.cmail, cphone: record.cphone });

  return {
    found: true,
    useFallback: false,
    recordId: record.id,
    name: record.name,
    batch: record.batch,
    branch: record.branch,
    maskedEmail: masked.maskedEmail,
    maskedPhone: masked.maskedPhone,
  };
};

const alumniotp = async (input: {
  recordId: string;
  channel: 'email' | 'phone';
}) => {
  const record = await prisma.recordimp.findUnique({
    where: { id: input.recordId },
  });

  if (!record) {
    throw new notf_error('Alumni record not found');
  }

  const otp = genotp();

  if (input.channel === 'email') {
    if (!record.cmail) {
      throw new bad_error('No email on record for this alumnus');
    }
    await storeotp('alumni_record', `${record.id}:email`, otp);
    await sendotpmail(record.cmail, otp, 'alumni record verification');
  } else {
    if (!record.cphone) {
      throw new bad_error('No phone number on record for this alumnus');
    }
    await storeotp('alumni_record', `${record.id}:phone`, otp);
    await sendotpmess(record.cphone, otp, 'alumni record verification');
  }

  return { sent: true, channel: input.channel };
};

const alumniverifyotp = async (input: {
  recordId: string;
  channel: 'email' | 'phone';
  otp: string;
}) => {
  const record = await prisma.recordimp.findUnique({
    where: { id: input.recordId },
  });

  if (!record) {
    throw new notf_error('Alumni record not found');
  }

  const isValid = await verifyotp(
    'alumni_record',
    `${record.id}:${input.channel}`,
    input.otp
  );

  if (!isValid) {
    throw new unauth_error('Invalid OTP');
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { rollNo: record.rollNo },
        ...(record.cmail ? [{ personalEmail: record.cmail }] : []),
        ...(record.cphone ? [{ phone: record.cphone }] : []),
      ],
    },
  });

  if (existing?.isSuspended) {
    throw new forb_erorr('Account is suspended');
  }

  const savedUser = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          name: record.name,
          rollNo: record.rollNo,
          batch: record.batch,
          branch: record.branch,
          ...(record.cmail && !existing.personalEmail
            ? { personalEmail: record.cmail }
            : {}),
          ...(record.cphone && !existing.phone ? { phone: record.cphone } : {}),
          role: user_daayitwa.guzrahuastudent,
          verificationStatus: verify.verified,
        },
      })
    : await prisma.user.create({
        data: {
          name: record.name,
          rollNo: record.rollNo,
          batch: record.batch,
          branch: record.branch,
          personalEmail: record.cmail,
          phone: record.cphone,
          role: user_daayitwa.guzrahuastudent,
          verificationStatus: verify.verified,
        },
      });

  await prisma.alumni_profile.upsert({
    where: { userId: savedUser.id },
    update: {},
    create: { userId: savedUser.id },
  });

  return issue_token(savedUser);
};

const alumnifallback = async (input: {
  linkedinCode: string;
  redirecturl?: string;
  rollNo?: string;
  name?: string;
  batch?: number;
  branch?: string;
  personalEmail?: string;
  linkedinUrl?: string;
  file: Express.Multer.File;
}) => {
  const liProfile = await verifylinkcode(input.linkedinCode, input.redirecturl);
  const normalizedRoll = input.rollNo?.trim().toUpperCase();
  const normalizedEmail =
    input.personalEmail?.trim().toLowerCase() ||
    liProfile.email?.toLowerCase() ||
    null;

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { linkedinId: liProfile.provid },
        ...(normalizedRoll ? [{ rollNo: normalizedRoll }] : []),
        ...(normalizedEmail ? [{ personalEmail: normalizedEmail }] : []),
      ],
    },
  });

  if (existing?.isSuspended) {
    throw new forb_erorr('Account is suspended');
  }

  if (existing && existing.verificationStatus === verify.verified) {
    return issue_token(existing);
  }

  const resolvedName =
    input.name?.trim() || liProfile.name || existing?.name || 'Alumni Applicant';

  const savedUser = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          name: resolvedName,
          linkedinId: liProfile.provid,
          ...(normalizedRoll ? { rollNo: normalizedRoll } : {}),
          ...(input.batch ? { batch: input.batch } : {}),
          ...(input.branch ? { branch: input.branch.trim().toUpperCase() } : {}),
          ...(normalizedEmail && !existing.personalEmail
            ? { personalEmail: normalizedEmail }
            : {}),
          role: user_daayitwa.guzrahuastudent,
          verificationStatus: verify.pending,
        },
      })
    : await prisma.user.create({
        data: {
          name: resolvedName,
          rollNo: normalizedRoll || null,
          batch: input.batch || null,
          branch: input.branch?.trim().toUpperCase() || null,
          personalEmail: normalizedEmail,
          linkedinId: liProfile.provid,
          role: user_daayitwa.guzrahuastudent,
          verificationStatus: verify.pending,
        },
      });

  const recordMatch = normalizedRoll
    ? await prisma.recordimp.findUnique({
        where: { rollNo: normalizedRoll },
        select: { rollNo: true, name: true, batch: true },
      })
    : null;

  const dockey = await upload_doc(savedUser.id, input.file);

  const aiResult = await analyzedoc({
    buffer: input.file.buffer,
    mimeType: input.file.mimetype,
    linkedinName: liProfile.name,
    recordMatch,
  });

  const linkedinurl =
    input.linkedinUrl?.trim() ||
    liProfile.purl ||
    `https://www.linkedin.com/in/${liProfile.provid}`;

  const submission = await prisma.submission_onboard.create({
    data: {
      userId: savedUser.id,
      dockey,
      linkedinurl,
      aijson: aiResult as unknown as Prisma.InputJsonValue,
      status: verify.pending,
    },
  });

  const tokens = await issue_token(savedUser);

  return {
    ...tokens,
    submissionId: submission.id,
    status: verify.pending,
    aiSummary: aiResult,
  };
};

const authurl = async (input: {
  provider: 'google' | 'linkedin';
  state: string;
  redirecturl?: string;
}) => {
  const url =
    input.provider === 'google'
      ? geturlauth(input.state, input.redirecturl)
      : getlinkedurl(input.state, input.redirecturl);
  return { url };
};

const oauthlogin = async (input: {
  provider: 'google' | 'linkedin';
  code: string;
  redirecturl?: string;
}) => {
  const profile =
    input.provider === 'google'
      ? await verifycode(input.code, input.redirecturl)
      : await verifylinkcode(input.code, input.redirecturl);

  const providerWhere =
    input.provider === 'google'
      ? { googleId: profile.provid }
      : { linkedinId: profile.provid };

  const foundUser = await prisma.user.findFirst({
    where: {
      OR: [
        providerWhere,
        ...(profile.email
          ? [
              { personalEmail: profile.email.toLowerCase() },
              { collegeEmail: profile.email.toLowerCase() },
            ]
          : []),
      ],
    },
  });

  if (!foundUser) {
    throw new notf_error(
      'No linked account found. Complete student or alumni verification first.'
    );
  }

  if (foundUser.isSuspended) {
    throw new forb_erorr('Account is suspended');
  }

  if (
    (input.provider === 'google' && !foundUser.googleId) ||
    (input.provider === 'linkedin' && !foundUser.linkedinId)
  ) {
    const updated = await prisma.user.update({
      where: { id: foundUser.id },
      data:
        input.provider === 'google'
          ? { googleId: profile.provid }
          : { linkedinId: profile.provid },
    });
    return issue_token(updated);
  }

  return issue_token(foundUser);
};

const oauthlink = async (
  userId: string,
  input: {
    provider: 'google' | 'linkedin';
    code: string;
    redirecturl?: string;
    linkedinUrl?: string;
  }
) => {
  const profile =
    input.provider === 'google'
      ? await verifycode(input.code, input.redirecturl)
      : await verifylinkcode(input.code, input.redirecturl);

  const conflict = await prisma.user.findFirst({
    where: {
      id: { not: userId },
      ...(input.provider === 'google'
        ? { googleId: profile.provid }
        : { linkedinId: profile.provid }),
    },
  });

  if (conflict) {
    throw new conflict_error(
      'This OAuth account is already linked to another user'
    );
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data:
      input.provider === 'google'
        ? { googleId: profile.provid }
        : { linkedinId: profile.provid },
  });

  const resolvedLinkedinUrl = input.linkedinUrl?.trim() || profile.purl;
  if (
    input.provider === 'linkedin' &&
    resolvedLinkedinUrl &&
    updated.role === user_daayitwa.guzrahuastudent
  ) {
    await prisma.alumni_profile.upsert({
      where: { userId },
      update: { linkedinUrl: resolvedLinkedinUrl },
      create: { userId, linkedinUrl: resolvedLinkedinUrl },
    });
  }

  return { linked: true, provider: input.provider };
};

const gradotp = async (
  userId: string,
  input: { personalEmail: string; phone: string }
) => {
  const personalEmail = input.personalEmail.trim().toLowerCase();
  const phone = input.phone.trim();

  const currentUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!currentUser) {
    throw new notf_error('User not found');
  }

  if (currentUser.graduationCheckoutDone) {
    throw new bad_error('Graduation checkout is already completed');
  }

  if (currentUser.collegeEmail === personalEmail) {
    throw new bad_error('Personal email must differ from college email');
  }

  const emailTaken = await prisma.user.findFirst({
    where: { id: { not: userId }, personalEmail },
  });
  if (emailTaken) {
    throw new conflict_error('Personal email is already in use');
  }

  const phoneTaken = await prisma.user.findFirst({
    where: { id: { not: userId }, phone },
  });
  if (phoneTaken) {
    throw new conflict_error('Phone number is already in use');
  }

  const emailOtp = genotp();
  const phoneOtp = genotp();

  await storeotp('grad_email', `${userId}:${personalEmail}`, emailOtp);
  await storeotp('grad_phone', `${userId}:${phone}`, phoneOtp);

  await Promise.all([
    sendotpmail(personalEmail, emailOtp, 'graduation checkout email'),
    sendotpmess(phone, phoneOtp, 'graduation checkout phone'),
  ]);

  return { sent: true, personalEmail, phone };
};

const graddone = async (
  userId: string,
  input: {
    personalEmail: string;
    emailOtp: string;
    phone: string;
    phoneOtp: string;
    name?: string;
    company?: string;
    role?: string;
    city?: string;
    higherStudies?: string;
    linkedinUrl?: string;
  }
) => {
  const personalEmail = input.personalEmail.trim().toLowerCase();
  const phone = input.phone.trim();

  const [emailOk, phoneOk] = await Promise.all([
    verifyotp('grad_email', `${userId}:${personalEmail}`, input.emailOtp),
    verifyotp('grad_phone', `${userId}:${phone}`, input.phoneOtp),
  ]);

  if (!emailOk || !phoneOk) {
    throw new unauth_error('Invalid graduation checkout OTP');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const savedUser = await tx.user.update({
      where: { id: userId },
      data: {
        personalEmail,
        phone,
        graduationCheckoutDone: true,
        ...(input.name?.trim() ? { name: input.name.trim() } : {}),
      },
    });

    await tx.alumni_profile.upsert({
      where: { userId },
      update: {
        ...(input.company ? { company: input.company.trim() } : {}),
        ...(input.role ? { role: input.role.trim() } : {}),
        ...(input.city ? { city: input.city.trim() } : {}),
        ...(input.higherStudies
          ? { higherStudies: input.higherStudies.trim() }
          : {}),
        ...(input.linkedinUrl ? { linkedinUrl: input.linkedinUrl.trim() } : {}),
      },
      create: {
        userId,
        company: input.company?.trim() || null,
        role: input.role?.trim() || null,
        city: input.city?.trim() || null,
        higherStudies: input.higherStudies?.trim() || null,
        linkedinUrl: input.linkedinUrl?.trim() || null,
      },
    });

    return savedUser;
  });

  return {
    graduationCheckoutDone: updated.graduationCheckoutDone,
    personalEmail: updated.personalEmail,
    phone: updated.phone,
  };
};

const adminlogin = async (input: { email: string; otp?: string }) => {
  const email = input.email.trim().toLowerCase();
  const adminUser = await prisma.user.findFirst({
    where: {
      role: user_daayitwa.admin,
      OR: [{ collegeEmail: email }, { personalEmail: email }],
    },
  });

  if (!adminUser) {
    throw new unauth_error('Admin account not found');
  }

  if (adminUser.isSuspended) {
    throw new forb_erorr('Account is suspended');
  }

  if (!input.otp) {
    const otp = genotp();
    await storeotp('admin_login', email, otp);
    await sendotpmail(email, otp, 'admin login');
    return { otpSent: true, email };
  }

  const isValid = await verifyotp('admin_login', email, input.otp);
  if (!isValid) {
    throw new unauth_error('Invalid OTP');
  }

  return issue_token(adminUser);
};

const refresh = async (input: { refreshToken: string }) => {
  return rotate_token(input.refreshToken);
};

const logout = async (userId: string, input: { jti?: string }) => {
  await revoke_token(userId, input.jti);
};

const me = async (userId: string) => {
  const foundUser = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      rollNo: true,
      batch: true,
      branch: true,
      collegeEmail: true,
      personalEmail: true,
      phone: true,
      role: true,
      verificationStatus: true,
      isSuspended: true,
      graduationCheckoutDone: true,
      googleId: true,
      linkedinId: true,
      alumniProfile: true,
      submissions: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          status: true,
          rejectionReason: true,
          linkedinurl: true,
          createdAt: true,
          reviewedAt: true,
        },
      },
    },
  });

  if (!foundUser) {
    throw new notf_error('User not found');
  }

  const { submissions, googleId, linkedinId, ...rest } = foundUser;

  return {
    ...rest,
    hasGoogleLinked: Boolean(googleId),
    hasLinkedinLinked: Boolean(linkedinId),
    latestSubmission: submissions[0] || null,
  };
};

export {
  issue_token,
  extractrollbatch,
  studetotp,
  studentverifyotp,
  alumnisearch,
  alumniotp,
  alumniverifyotp,
  alumnifallback,
  authurl,
  oauthlogin,
  oauthlink,
  gradotp,
  graddone,
  adminlogin,
  refresh,
  logout,
  me,
};
