import { Prisma, reportkahaal, user_daayitwa, verify } from '@prisma/client';
import prisma from '../../config/db';
import env from '../../config/env';
import { parsemulti } from '../../utils/csv_padh';
import { bad_error, conflict_error, notf_error } from '../../utils/errors';
import { revoke_token } from '../../utils/jwt';
import { isCollegeEmail } from '../../utils/validators';
import { get_achawaladoc } from '../../services/storage.service';
import { send_rawat_wala_email } from '../../services/email.service';
import { evictUsersFromChatRooms } from '../chat/chat.khalnaayak';

const importBatchCsv = async (
  adminId: string,
  file: Express.Multer.File,
  batchIdInput?: string
) => {
  const parsedcsv = parsemulti(file.buffer);
  const multipleidimport = batchIdInput?.trim() || `batch-${Date.now()}`;

  if (parsedcsv.records.length > 0) {
    await prisma.$transaction(
      parsedcsv.records.map((row) =>
        prisma.recordimp.upsert({
          where: { rollNo: row.rollNo },
          update: {
            name: row.name,
            batch: row.batch,
            branch: row.branch,
            cmail: row.cmail,
            cphone: row.cphone,
            multipleid: multipleidimport,
          },
          create: {
            rollNo: row.rollNo,
            name: row.name,
            batch: row.batch,
            branch: row.branch,
            cmail: row.cmail,
            cphone: row.cphone,
            multipleid: multipleidimport,
          },
        })
      )
    );
  }

  await prisma.activity.create({
    data: {
      userId: adminId,
      eventType: 'admin_csv_import',
      metadataJson: {
        batchImportId: multipleidimport,
        importedCount: parsedcsv.records.length,
        errorCount: parsedcsv.errors.length,
      },
    },
  });

  return {
    batchImportId: multipleidimport,
    importedCount: parsedcsv.records.length,
    errorCount: parsedcsv.errors.length,
    errors: parsedcsv.errors,
  };
};

const listVerifications = async (query: {
  status?: verify;
  page?: number | string;
  limit?: number | string;
}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;
  const statusFilter = query.status || verify.pending;

  const [total, submissions] = await Promise.all([
    prisma.submission_onboard.count({
      where: { status: statusFilter },
    }),
    prisma.submission_onboard.findMany({
      where: { status: statusFilter },
      orderBy: { createdAt: 'asc' },
      skip,
      take: limit,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            rollNo: true,
            batch: true,
            branch: true,
            personalEmail: true,
            collegeEmail: true,
            role: true,
            linkedinId: true,
            verificationStatus: true,
          },
        },
        reviewer: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
  ]);

  const items = await Promise.all(
    submissions.map(async (sub) => {
      let signedoc: string | null = null;
      try {
        signedoc = await get_achawaladoc(sub.dockey);
      } catch {
        signedoc = null;
      }

      return {
        ...sub,
        signedDocUrl: signedoc,
      };
    })
  );

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const reviewVerification = async (
  adminId: string,
  submissionId: string,
  input: {
    decision: 'verified' | 'rejected';
    rejectionReason?: string;
  }
) => {
  const submitrec = await prisma.submission_onboard.findUnique({
    where: { id: submissionId },
    include: { user: true },
  });

  if (!submitrec) {
    throw new notf_error('Verification submission not found');
  }

  if (submitrec.status !== verify.pending) {
    throw new bad_error('Submission has already been reviewed');
  }

  if (input.decision === verify.rejected && !input.rejectionReason?.trim()) {
    throw new bad_error(
      'Rejection reason is required when rejecting a submission'
    );
  }

  const isGraduation =
    submitrec.submissionType === 'graduation' ||
    submitrec.user.role === user_daayitwa.student;

  const now = new Date();
  let updated;

  try {
    updated = await prisma.$transaction(async (tx) => {
      if (input.decision === verify.verified) {
        if (submitrec.claimedRollNo) {
          const holder = await tx.user.findFirst({
            where: {
              rollNo: submitrec.claimedRollNo,
              id: { not: submitrec.userId },
            },
            select: { id: true },
          });
          if (holder) {
            throw new conflict_error(
              'Claimed roll number is already held by another account'
            );
          }
        }

        const savedSubmission = await tx.submission_onboard.update({
          where: { id: submissionId },
          data: {
            status: verify.verified,
            rejectionReason: null,
            reviewd: adminId,
            reviewedAt: now,
          },
        });

        await tx.user.update({
          where: { id: submitrec.userId },
          data: {
            verificationStatus: verify.verified,
            role: user_daayitwa.guzrahuastudent,
            ...(submitrec.claimedRollNo
              ? { rollNo: submitrec.claimedRollNo }
              : {}),
          },
        });

        await tx.alumni_profile.upsert({
          where: { userId: submitrec.userId },
          update: submitrec.linkedinurl
            ? { linkedinUrl: submitrec.linkedinurl }
            : {},
          create: {
            userId: submitrec.userId,
            ...(submitrec.linkedinurl
              ? { linkedinUrl: submitrec.linkedinurl }
              : {}),
          },
        });

        await tx.activity.create({
          data: {
            userId: adminId,
            eventType: 'admin_verification_reviewed',
            metadataJson: {
              submissionId,
              applicantUserId: submitrec.userId,
              decision: verify.verified,
              submissionType: submitrec.submissionType || (isGraduation ? 'graduation' : 'alumni_signup'),
            },
          },
        });

        return savedSubmission;
      }

      // Rejected path
      const savedSubmission = await tx.submission_onboard.update({
        where: { id: submissionId },
        data: {
          status: verify.rejected,
          rejectionReason: input.rejectionReason!.trim(),
          reviewd: adminId,
          reviewedAt: now,
        },
      });

      // Students uploading a degree stay a verified student when rejected and can upload again!
      if (!isGraduation) {
        await tx.user.update({
          where: { id: submitrec.userId },
          data: {
            verificationStatus: verify.rejected,
            role: user_daayitwa.guzrahuastudent,
          },
        });
      }

      await tx.activity.create({
        data: {
          userId: adminId,
          eventType: 'admin_verification_reviewed',
          metadataJson: {
            submissionId,
            applicantUserId: submitrec.userId,
            decision: verify.rejected,
            submissionType: submitrec.submissionType || (isGraduation ? 'graduation' : 'alumni_signup'),
          },
        },
      });

      return savedSubmission;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new conflict_error(
        'Claimed roll number is already held by another account'
      );
    }
    throw error;
  }

  const notifyEmail =
    submitrec.user.personalEmail || submitrec.user.collegeEmail;
  if (notifyEmail) {
    try {
      await send_rawat_wala_email(
        notifyEmail,
        input.decision === verify.verified,
        input.rejectionReason
      );
    } catch (error) {
      console.error('Failed to send verification status email:', error);
    }
  }

  return updated;
};

const listReports = async (query: {
  status?: reportkahaal;
  page?: number | string;
  limit?: number | string;
}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const where = query.status ? { status: query.status } : {};

  const [total, items] = await Promise.all([
    prisma.report.count({ where }),
    prisma.report.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      include: {
        reporter: {
          select: { id: true, name: true, batch: true, role: true },
        },
        reportedUser: {
          select: {
            id: true,
            name: true,
            rollNo: true,
            batch: true,
            branch: true,
            isSuspended: true,
          },
        },
        request: {
          select: {
            id: true,
            type: true,
            status: true,
            payloadJson: true,
          },
        },
        resolvedBy: {
          select: { id: true, name: true },
        },
      },
    }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// When a user is reported (open or closed/resolved), admins can read THAT report's chat only.
// Log which admin opened it.
const getReportChat = async (adminId: string, reportId: string) => {
  const report = await prisma.report.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      requestId: true,
      reporterId: true,
      reportedUserId: true,
      status: true,
    },
  });

  if (!report) {
    throw new notf_error('Report not found');
  }

  if (!report.requestId) {
    throw new notf_error('This report is not linked to a chat conversation');
  }

  const messages = await prisma.message_hist.findMany({
    where: { requestId: report.requestId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      requestId: true,
      senderId: true,
      body: true,
      createdAt: true,
    },
  });

  await prisma.activity.create({
    data: {
      userId: adminId,
      eventType: 'admin_report_chat_viewed',
      metadataJson: {
        reportId: report.id,
        requestId: report.requestId,
        reportStatus: report.status,
      },
    },
  });

  return {
    reportId: report.id,
    requestId: report.requestId,
    status: report.status,
    messages,
  };
};

const resolveReport = async (
  adminId: string,
  reportId: string,
  input: {
    status: reportkahaal;
    suspendReportedUser?: boolean;
  }
) => {
  const existing = await prisma.report.findUnique({
    where: { id: reportId },
  });

  if (!existing) {
    throw new notf_error('Report not found');
  }

  // Note: dismissing closes the case ONLY. Any block placed by the reporter stays
  // until the blocker explicitly calls Unblock.
  const updated = await prisma.$transaction(async (tx) => {
    const savedReport = await tx.report.update({
      where: { id: reportId },
      data: {
        status: input.status,
        resolvedById: adminId,
      },
    });

    if (input.suspendReportedUser) {
      await tx.user.update({
        where: { id: existing.reportedUserId },
        data: {
          isSuspended: true,
          tokenVersion: { increment: 1 },
        },
      });
    }

    await tx.activity.create({
      data: {
        userId: adminId,
        eventType: 'admin_report_resolved',
        metadataJson: {
          reportId,
          reportedUserId: existing.reportedUserId,
          status: input.status,
          suspendReportedUser: Boolean(input.suspendReportedUser),
        },
      },
    });

    return savedReport;
  });

  if (input.suspendReportedUser) {
    await revoke_token(existing.reportedUserId);
    if (existing.requestId) {
      evictUsersFromChatRooms([existing.requestId], [existing.reportedUserId]);
    }
  }

  return updated;
};

const suspendUser = async (
  adminId: string,
  targetUserId: string,
  input: {
    isSuspended: boolean;
    reason?: string;
  }
) => {
  if (adminId === targetUserId) {
    throw new bad_error('You cannot change your own suspension status');
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
  });

  if (!target) {
    throw new notf_error('User not found');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const savedUser = await tx.user.update({
      where: { id: targetUserId },
      data: {
        isSuspended: input.isSuspended,
        ...(input.isSuspended ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: {
        id: true,
        name: true,
        role: true,
        isSuspended: true,
      },
    });

    await tx.activity.create({
      data: {
        userId: adminId,
        eventType: 'admin_user_suspension',
        metadataJson: {
          targetUserId,
          isSuspended: input.isSuspended,
          reason: input.reason?.trim() || null,
        },
      },
    });

    return savedUser;
  });

  if (input.isSuspended) {
    await revoke_token(targetUserId);
  }

  return updated;
};

// Lost both emails: admin sets a new verified backup email after offline identity check, and revokes sessions
const setUserBackupEmail = async (
  adminId: string,
  targetUserId: string,
  input: {
    backupEmail: string;
    reason?: string;
  }
) => {
  const email = input.backupEmail.trim().toLowerCase();

  if (isCollegeEmail(email, env.collegeemaildomain)) {
    throw new bad_error('Backup email must be a non-college email address');
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, role: true },
  });

  if (!target) {
    throw new notf_error('User not found');
  }

  if (target.role === user_daayitwa.admin) {
    throw new bad_error('Cannot change admin email via recovery route');
  }

  const taken = await prisma.user.findFirst({
    where: {
      id: { not: targetUserId },
      OR: [{ personalEmail: email }, { collegeEmail: email }],
    },
    select: { id: true },
  });

  if (taken) {
    throw new conflict_error('This email is already in use by another account');
  }

  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const savedUser = await tx.user.update({
        where: { id: targetUserId },
        data: {
          personalEmail: email,
          backupEmailVerified: true,
          tokenVersion: { increment: 1 },
        },
        select: {
          id: true,
          name: true,
          personalEmail: true,
          backupEmailVerified: true,
        },
      });

      await tx.activity.create({
        data: {
          userId: adminId,
          eventType: 'admin_backup_email_reset',
          metadataJson: {
            targetUserId,
            reason: input.reason?.trim() || null,
          },
        },
      });

      return savedUser;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new conflict_error('This email is already in use by another account');
    }
    throw error;
  }

  await revoke_token(targetUserId);

  return updated;
};

export {
  importBatchCsv,
  listVerifications,
  reviewVerification,
  listReports,
  getReportChat,
  resolveReport,
  suspendUser,
  setUserBackupEmail,
};
