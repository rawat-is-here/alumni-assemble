import crypto from 'crypto';
import { Prisma, user_daayitwa, verify } from '@prisma/client';
import prisma from '../../config/db';
import env from '../../config/env';
import redis from '../../config/redis_ke_listeners';
import {
  refresh_token,
  revoke_token,
  rotate_token,
  sign_token,
  verify_refresh_token,
} from '../../utils/jwt';
import { genotp, storeotp, verifyotp } from '../../utils/otp';
import {
  DUMMY_PASSWORD_HASH,
  clearLoginFailures,
  hashPassword,
  isLoginLocked,
  recordLoginFailure,
  verifyPassword,
} from '../../utils/password';
import {
  isCollegeEmail,
  isValidLinkedinProfileUrl,
  parseStudentCollegeEmail,
} from '../../utils/validators';
import {
  app_ka_error,
  bad_error,
  conflict_error,
  forb_erorr,
  notf_error,
  unauth_error,
} from '../../utils/errors';
import { sendotpmail } from '../../services/email.service';
import { upload_doc } from '../../services/storage.service';
import { getlinkedurl, verifylinkcode } from '../../services/oauth.service';

const OAUTH_STATE_TTL_SEC = 600;

const CONSUME_OAUTH_STATE_LUA = `
local val = redis.call('GET', KEYS[1])
if not val then
  return nil
end
redis.call('DEL', KEYS[1])
return val
`;

const issue_token = async (userRecord: {
  id: string;
  name: string;
  rollNo: string | null;
  batch: number | null;
  branch: string | null;
  role: user_daayitwa;
  verificationStatus: verify;
  tokenVersion?: number;
}) => {
  const tv = userRecord.tokenVersion ?? 0;
  const accessToken = sign_token({
    userId: userRecord.id,
    role: userRecord.role,
    tv,
  });
  const refreshToken = await refresh_token({
    userId: userRecord.id,
    role: userRecord.role,
    tv,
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
    },
  };
};

const findUserByIdentifier = async (identifierRaw: string) => {
  const trimmed = identifierRaw.trim();
  const lower = trimmed.toLowerCase();
  const upper = trimmed.toUpperCase();

  if (trimmed.includes('@')) {
    return prisma.user.findFirst({
      where: {
        OR: [
          { collegeEmail: lower },
          { personalEmail: lower, backupEmailVerified: true },
        ],
      },
    });
  }

  return prisma.user.findUnique({
    where: { rollNo: upper },
  });
};

const ensureAdminAccount = async (): Promise<void> => {
  const adminEmail = env.ADMIN_EMAIL.trim().toLowerCase();
  if (!adminEmail) {
    return;
  }

  const existing = await prisma.user.findFirst({
    where: {
      role: user_daayitwa.admin,
      OR: [{ collegeEmail: adminEmail }, { personalEmail: adminEmail }],
    },
  });

  if (existing) {
    return;
  }

  const isCollege = isCollegeEmail(adminEmail, env.collegeemaildomain);

  await prisma.user.create({
    data: {
      name: 'Portal Admin',
      collegeEmail: isCollege ? adminEmail : null,
      personalEmail: isCollege ? null : adminEmail,
      backupEmailVerified: !isCollege,
      role: user_daayitwa.admin,
      verificationStatus: verify.verified,
    },
  });
};

// 1. Student signup: college email OTP (student roll-number format only), name, password. No personal email.
const studetotp = async (input: { email: string }) => {
  const email = input.email.trim().toLowerCase();
  const parsed = parseStudentCollegeEmail(email, env.collegeemaildomain);

  if (!parsed) {
    throw new bad_error(
      `Please use a valid student roll-number @${env.collegeemaildomain} email (e.g. bt23cse001@${env.collegeemaildomain})`
    );
  }

  const otp = genotp();
  await storeotp('student_signup', email, otp);
  await sendotpmail(email, otp, 'student signup verification');

  return { sent: true, email };
};

const studentverifyotp = async (input: {
  email: string;
  otp: string;
  name: string;
  password: string;
}) => {
  const email = input.email.trim().toLowerCase();
  const parsed = parseStudentCollegeEmail(email, env.collegeemaildomain);

  if (!parsed) {
    throw new bad_error(
      `Please use a valid student roll-number @${env.collegeemaildomain} email`
    );
  }

  const isValid = await verifyotp('student_signup', email, input.otp);
  if (!isValid) {
    throw new unauth_error('Invalid OTP');
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ collegeEmail: email }, { rollNo: parsed.rollNo }],
    },
  });

  if (existing) {
    throw new conflict_error(
      'An account with this college email or roll number already exists'
    );
  }

  const passwordHash = await hashPassword(input.password);

  try {
    const savedUser = await prisma.user.create({
      data: {
        name: input.name.trim(),
        rollNo: parsed.rollNo,
        batch: parsed.batch,
        branch: parsed.branch,
        collegeEmail: email,
        personalEmail: null,
        backupEmailVerified: false,
        passwordHash,
        role: user_daayitwa.student,
        verificationStatus: verify.verified,
      },
    });

    return issue_token(savedUser);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new conflict_error(
        'An account with this college email or roll number already exists'
      );
    }
    throw error;
  }
};

// 2. Password login: BT ID or college/verified backup email + password, atomic lockout (8/acct+IP, 50/acct, 15 min)
const login = async (
  input: { identifier: string; password: string },
  ip: string
) => {
  const identifier = input.identifier.trim();
  const foundUser = await findUserByIdentifier(identifier);
  const accountKey = foundUser ? foundUser.id : identifier.toLowerCase();

  if (await isLoginLocked(accountKey, ip)) {
    throw new app_ka_error(
      'Too many failed login attempts. Please try again in 15 minutes.',
      429
    );
  }

  const isAdmin = foundUser?.role === user_daayitwa.admin;
  const hashToCheck =
    foundUser && !isAdmin && foundUser.passwordHash
      ? foundUser.passwordHash
      : DUMMY_PASSWORD_HASH;

  const passwordOk = await verifyPassword(input.password, hashToCheck);

  if (!foundUser || isAdmin || !foundUser.passwordHash || !passwordOk) {
    const failure = await recordLoginFailure(accountKey, ip);
    if (failure.locked) {
      throw new app_ka_error(
        'Too many failed login attempts. Please try again in 15 minutes.',
        429
      );
    }
    throw new unauth_error('Invalid credentials');
  }

  if (foundUser.isSuspended) {
    throw new forb_erorr('Account is suspended');
  }

  await clearLoginFailures(accountKey, ip);
  return issue_token(foundUser);
};

// 3. Forgot password: OTP to college email or VERIFIED backup email, uniform response (no enumeration)
const FORGOT_PASSWORD_MSG =
  'If an eligible account exists, a password reset OTP has been sent.';

const forgotPassword = async (input: {
  identifier: string;
  channel?: 'college' | 'backup';
}) => {
  const foundUser = await findUserByIdentifier(input.identifier);

  if (
    !foundUser ||
    foundUser.isSuspended ||
    foundUser.role === user_daayitwa.admin ||
    !foundUser.passwordHash
  ) {
    return { sent: true, message: FORGOT_PASSWORD_MSG };
  }

  let destination: string | null = null;
  if (input.channel === 'backup') {
    destination =
      foundUser.backupEmailVerified && foundUser.personalEmail
        ? foundUser.personalEmail
        : null;
  } else if (input.channel === 'college') {
    destination = foundUser.collegeEmail;
  } else {
    destination =
      foundUser.collegeEmail ||
      (foundUser.backupEmailVerified ? foundUser.personalEmail : null);
  }

  if (!destination) {
    return { sent: true, message: FORGOT_PASSWORD_MSG };
  }

  const otp = genotp();
  await storeotp('password_reset', foundUser.id, otp);
  await sendotpmail(destination, otp, 'password reset');

  return { sent: true, message: FORGOT_PASSWORD_MSG };
};

const resetPassword = async (input: {
  identifier: string;
  otp: string;
  newPassword: string;
}) => {
  const foundUser = await findUserByIdentifier(input.identifier);

  if (
    !foundUser ||
    foundUser.isSuspended ||
    foundUser.role === user_daayitwa.admin ||
    !foundUser.passwordHash
  ) {
    throw new bad_error('Invalid or expired OTP');
  }

  let isValid = false;
  try {
    isValid = await verifyotp('password_reset', foundUser.id, input.otp);
  } catch (error) {
    if (error instanceof app_ka_error && error.statusCode === 429) {
      throw error;
    }
    throw new bad_error('Invalid or expired OTP');
  }

  if (!isValid) {
    throw new bad_error('Invalid or expired OTP');
  }

  const passwordHash = await hashPassword(input.newPassword);

  await prisma.user.update({
    where: { id: foundUser.id },
    data: {
      passwordHash,
      tokenVersion: { increment: 1 },
    },
  });

  await revoke_token(foundUser.id);

  return { reset: true, message: 'Password updated. Please log in again.' };
};

// 4. Profile: verify backup (non-college) email with current password + OTP
const backupEmailSendOtp = async (
  userId: string,
  input: { email: string; currentPassword: string },
  ip: string
) => {
  const email = input.email.trim().toLowerCase();

  if (isCollegeEmail(email, env.collegeemaildomain)) {
    throw new bad_error('Backup email must be a non-college email address');
  }

  if (await isLoginLocked(userId, ip)) {
    throw new app_ka_error(
      'Too many failed attempts. Please try again in 15 minutes.',
      429
    );
  }

  const currentUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!currentUser || !currentUser.passwordHash) {
    throw new bad_error('Password verification is not available for this account');
  }

  const passwordOk = await verifyPassword(
    input.currentPassword,
    currentUser.passwordHash
  );
  if (!passwordOk) {
    const failure = await recordLoginFailure(userId, ip);
    if (failure.locked) {
      throw new app_ka_error(
        'Too many failed attempts. Please try again in 15 minutes.',
        429
      );
    }
    throw new unauth_error('Current password is incorrect');
  }

  const taken = await prisma.user.findFirst({
    where: {
      id: { not: userId },
      OR: [{ personalEmail: email }, { collegeEmail: email }],
    },
  });
  if (taken) {
    throw new conflict_error('This email is already associated with another account');
  }

  await clearLoginFailures(userId, ip);

  const otp = genotp();
  await storeotp('backup_email', `${userId}:${email}`, otp);
  await sendotpmail(email, otp, 'backup email verification');

  return { sent: true, email };
};

const backupEmailVerify = async (
  userId: string,
  input: { email: string; otp: string }
) => {
  const email = input.email.trim().toLowerCase();

  if (isCollegeEmail(email, env.collegeemaildomain)) {
    throw new bad_error('Backup email must be a non-college email address');
  }

  const isValid = await verifyotp('backup_email', `${userId}:${email}`, input.otp);
  if (!isValid) {
    throw new unauth_error('Invalid OTP');
  }

  const taken = await prisma.user.findFirst({
    where: {
      id: { not: userId },
      OR: [{ personalEmail: email }, { collegeEmail: email }],
    },
  });
  if (taken) {
    throw new conflict_error('This email is already associated with another account');
  }

  try {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        personalEmail: email,
        backupEmailVerified: true,
      },
      select: {
        personalEmail: true,
        backupEmailVerified: true,
      },
    });
    return updated;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new conflict_error('This email is already associated with another account');
    }
    throw error;
  }
};

// 5. Connect LinkedIn (server-checked OAuth state, validated linkedin.com/in/ URL, NOT proof of alumni status)
const linkedinAuthUrl = async (
  userId: string,
  input: { redirecturl?: string }
) => {
  const state = crypto.randomBytes(24).toString('hex');
  await redis.set(
    `oauth_state:linkedin:${state}`,
    userId,
    'EX',
    OAUTH_STATE_TTL_SEC
  );
  const url = getlinkedurl(state, input.redirecturl);
  return { url, state };
};

const oauthlink = async (
  userId: string,
  input: {
    code: string;
    state: string;
    redirecturl?: string;
    linkedinUrl?: string;
  }
) => {
  const stateKey = `oauth_state:linkedin:${input.state}`;
  const storedUserId = await redis.eval(CONSUME_OAUTH_STATE_LUA, 1, stateKey);

  if (!storedUserId || String(storedUserId) !== userId) {
    throw new unauth_error('Invalid or expired OAuth state');
  }

  const profile = await verifylinkcode(input.code, input.redirecturl);

  const candidateUrl = input.linkedinUrl?.trim() || profile.purl?.trim() || null;
  if (candidateUrl && !isValidLinkedinProfileUrl(candidateUrl)) {
    throw new bad_error(
      'LinkedIn URL must be a valid linkedin.com/in/ profile URL'
    );
  }

  const conflict = await prisma.user.findFirst({
    where: {
      id: { not: userId },
      linkedinId: profile.provid,
    },
  });

  if (conflict) {
    throw new conflict_error(
      'This LinkedIn account is already linked to another user'
    );
  }

  // Note: NEVER changes role or verificationStatus — LinkedIn is not proof of being an alumnus
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { linkedinId: profile.provid },
  });

  if (candidateUrl && updated.role === user_daayitwa.guzrahuastudent) {
    await prisma.alumni_profile.upsert({
      where: { userId },
      update: { linkedinUrl: candidateUrl },
      create: { userId, linkedinUrl: candidateUrl },
    });
  }

  return {
    linked: true,
    provider: 'linkedin',
    linkedinUrl: candidateUrl,
  };
};

// 6. Graduation: logged-in verified student uploads degree; stays verified student until admin approves
const submitGraduation = async (
  userId: string,
  input: {
    linkedinUrl?: string;
    file: Express.Multer.File;
  }
) => {
  const currentUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!currentUser) {
    throw new notf_error('User not found');
  }

  if (currentUser.role !== user_daayitwa.student) {
    throw new forb_erorr('Only current students can submit a graduation request');
  }

  if (currentUser.verificationStatus !== verify.verified) {
    throw new forb_erorr('Only verified students can submit a graduation request');
  }

  const existingPending = await prisma.submission_onboard.findFirst({
    where: {
      userId,
      status: verify.pending,
    },
  });
  if (existingPending) {
    throw new conflict_error('You already have a pending verification submission');
  }

  const dockey = await upload_doc(userId, input.file);

  // Never send ID/degree documents to any AI service
  const submission = await prisma.submission_onboard.create({
    data: {
      userId,
      dockey,
      linkedinurl: input.linkedinUrl?.trim() || null,
      claimedRollNo: null,
      submissionType: 'graduation',
      status: verify.pending,
    },
  });

  return {
    submissionId: submission.id,
    status: submission.status,
    role: currentUser.role,
    verificationStatus: currentUser.verificationStatus,
  };
};

// 7. Older alumni without college email: personal email OTP + password + doc; always creates NEW pending account
const alumniSendOtp = async (input: { email: string }) => {
  const email = input.email.trim().toLowerCase();

  if (isCollegeEmail(email, env.collegeemaildomain)) {
    throw new bad_error(
      `Use student signup for @${env.collegeemaildomain} addresses, or provide a personal email`
    );
  }

  const otp = genotp();
  await storeotp('alumni_signup', email, otp);
  await sendotpmail(email, otp, 'alumni signup verification');

  return { sent: true, email };
};

const alumniRegister = async (input: {
  email: string;
  otp: string;
  password: string;
  name: string;
  rollNo: string;
  batch: number;
  branch: string;
  linkedinUrl?: string;
  file: Express.Multer.File;
}) => {
  const email = input.email.trim().toLowerCase();
  const normalizedRoll = input.rollNo.trim().toUpperCase();

  if (isCollegeEmail(email, env.collegeemaildomain)) {
    throw new bad_error(
      `Personal email cannot be a @${env.collegeemaildomain} college address`
    );
  }

  const isValid = await verifyotp('alumni_signup', email, input.otp);
  if (!isValid) {
    throw new unauth_error('Invalid OTP');
  }

  // Never touch any existing account. Fail cleanly if personal email is already registered.
  const existingEmail = await prisma.user.findUnique({
    where: { personalEmail: email },
  });
  if (existingEmail) {
    throw new conflict_error('An account with this personal email already exists');
  }

  const passwordHash = await hashPassword(input.password);

  // Store rollNo ONLY on submission_onboard.claimedRollNo until admin approval!
  let savedUser;
  try {
    savedUser = await prisma.user.create({
      data: {
        name: input.name.trim(),
        rollNo: null,
        batch: input.batch,
        branch: input.branch.trim().toUpperCase(),
        collegeEmail: null,
        personalEmail: email,
        backupEmailVerified: true,
        passwordHash,
        role: user_daayitwa.guzrahuastudent,
        verificationStatus: verify.pending,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new conflict_error('An account with this personal email already exists');
    }
    throw error;
  }

  const dockey = await upload_doc(savedUser.id, input.file);

  // Never send ID/degree documents to any AI service
  const submission = await prisma.submission_onboard.create({
    data: {
      userId: savedUser.id,
      dockey,
      linkedinurl: input.linkedinUrl?.trim() || null,
      claimedRollNo: normalizedRoll,
      submissionType: 'alumni_signup',
      status: verify.pending,
    },
  });

  const tokens = await issue_token(savedUser);

  return {
    ...tokens,
    submissionId: submission.id,
    status: verify.pending,
    claimedRollNo: normalizedRoll,
  };
};

const alumniResubmit = async (
  userId: string,
  input: {
    rollNo?: string;
    linkedinUrl?: string;
    file: Express.Multer.File;
  }
) => {
  const currentUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!currentUser) {
    throw new notf_error('User not found');
  }

  if (currentUser.role !== user_daayitwa.guzrahuastudent) {
    throw new forb_erorr('Only alumni applicants can use this endpoint');
  }

  if (currentUser.verificationStatus === verify.verified) {
    throw new bad_error('Account is already verified');
  }

  const existingPending = await prisma.submission_onboard.findFirst({
    where: {
      userId,
      status: verify.pending,
    },
  });
  if (existingPending) {
    throw new conflict_error('You already have a pending verification submission');
  }

  const previous = await prisma.submission_onboard.findFirst({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: { claimedRollNo: true, linkedinurl: true },
  });

  const claimedRollNo =
    input.rollNo?.trim().toUpperCase() || previous?.claimedRollNo || null;

  const dockey = await upload_doc(userId, input.file);

  const submission = await prisma.$transaction(async (tx) => {
    const created = await tx.submission_onboard.create({
      data: {
        userId,
        dockey,
        linkedinurl: input.linkedinUrl?.trim() || previous?.linkedinurl || null,
        claimedRollNo,
        submissionType: 'alumni_signup',
        status: verify.pending,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: { verificationStatus: verify.pending },
    });

    return created;
  });

  return {
    submissionId: submission.id,
    status: submission.status,
    claimedRollNo: submission.claimedRollNo,
  };
};

// 8. Admin keeps OTP login
const ADMIN_OTP_MSG = 'If this is a valid admin email, an OTP has been sent.';

const adminlogin = async (input: { email: string; otp?: string }) => {
  const email = input.email.trim().toLowerCase();
  const configuredAdminEmail = env.ADMIN_EMAIL.trim().toLowerCase();

  const matchesConfig =
    !configuredAdminEmail || email === configuredAdminEmail;

  const adminUser = matchesConfig
    ? await prisma.user.findFirst({
        where: {
          role: user_daayitwa.admin,
          OR: [{ collegeEmail: email }, { personalEmail: email }],
        },
      })
    : null;

  if (!input.otp) {
    if (adminUser && !adminUser.isSuspended) {
      const otp = genotp();
      await storeotp('admin_login', email, otp);
      await sendotpmail(email, otp, 'admin login');
    }
    return { otpSent: true, message: ADMIN_OTP_MSG };
  }

  if (!adminUser || adminUser.isSuspended) {
    throw new unauth_error('Invalid OTP');
  }

  const isValid = await verifyotp('admin_login', email, input.otp);
  if (!isValid) {
    throw new unauth_error('Invalid OTP');
  }

  return issue_token(adminUser);
};

const refresh = async (input: { refreshToken: string }) => {
  const decoded = verify_refresh_token(input.refreshToken);
  const currentUser = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: {
      id: true,
      isSuspended: true,
      tokenVersion: true,
    },
  });

  if (!currentUser || currentUser.isSuspended) {
    throw new unauth_error('Account is unavailable or suspended');
  }

  const rotated = await rotate_token(
    input.refreshToken,
    currentUser.tokenVersion ?? 0
  );
  return {
    accessToken: rotated.accessToken,
    refreshToken: rotated.refreshToken,
  };
};

const logout = async (userId: string, input?: { jti?: string }) => {
  await revoke_token(userId, input?.jti);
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
      backupEmailVerified: true,
      phone: true,
      role: true,
      verificationStatus: true,
      isSuspended: true,
      linkedinId: true,
      alumniProfile: true,
      submissions: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          status: true,
          submissionType: true,
          claimedRollNo: true,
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

  const { submissions, linkedinId, ...rest } = foundUser;

  return {
    ...rest,
    hasLinkedinLinked: Boolean(linkedinId),
    latestSubmission: submissions[0] || null,
  };
};

export {
  issue_token,
  ensureAdminAccount,
  studetotp,
  studentverifyotp,
  login,
  forgotPassword,
  resetPassword,
  backupEmailSendOtp,
  backupEmailVerify,
  linkedinAuthUrl,
  oauthlink,
  submitGraduation,
  alumniSendOtp,
  alumniRegister,
  alumniResubmit,
  adminlogin,
  refresh,
  logout,
  me,
};
