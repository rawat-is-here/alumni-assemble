import { reportkahaal, user_daayitwa, verify } from '@prisma/client';
import prisma from '../../config/db';
import { parsemulti } from '../../utils/csv_padh';
import { bad_error, notf_error } from '../../utils/errors';
import { revoke_token } from '../../utils/jwt';
import { get_achawaladoc } from '../../services/storage.service';
import { send_rawat_wala_email } from '../../services/email.service';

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

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const savedSubmission = await tx.submission_onboard.update({
      where: { id: submissionId },
      data: {
        status: input.decision,
        rejectionReason:
          input.decision === verify.rejected
            ? input.rejectionReason!.trim()
            : null,
        reviewd: adminId,
        reviewedAt: now,
      },
    });

    await tx.user.update({
      where: { id: submitrec.userId },
      data: {
        verificationStatus: input.decision,
        role: user_daayitwa.guzrahuastudent,
      },
    });

    if (input.decision === verify.verified) {
      await tx.alumni_profile.upsert({
        where: { userId: submitrec.userId },
        update: { linkedinUrl: submitrec.linkedinurl },
        create: {
          userId: submitrec.userId,
          linkedinUrl: submitrec.linkedinurl,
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
          decision: input.decision,
        },
      },
    });

    return savedSubmission;
  });

  if (submitrec.user.personalEmail) {
    try {
      await send_rawat_wala_email(
        submitrec.user.personalEmail,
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
        data: { isSuspended: true },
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
      data: { isSuspended: input.isSuspended },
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

export {
  importBatchCsv,
  listVerifications,
  reviewVerification,
  listReports,
  resolveReport,
  suspendUser,
};
