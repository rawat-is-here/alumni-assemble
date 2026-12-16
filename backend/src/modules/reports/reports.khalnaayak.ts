import { reportkahaal, requeststatus } from '@prisma/client';
import prisma from '../../config/db';
import { bad_error, forb_erorr, notf_error } from '../../utils/errors';

const submitReport = async (
  reporterId: string,
  input: {
    reportedUserId: string;
    requestId?: string;
    reason: string;
  }
) => {
  if (reporterId === input.reportedUserId) {
    throw new bad_error('You cannot report yourself');
  }

  const targetuser = await prisma.user.findUnique({
    where: { id: input.reportedUserId },
    select: { id: true, name: true, role: true },
  });

  if (!targetuser) {
    throw new notf_error('Reported user not found');
  }

  if (input.requestId) {
    const reqRecord = await prisma.request.findUnique({
      where: { id: input.requestId },
    });

    if (!reqRecord) {
      throw new notf_error('Referenced request not found');
    }

    if (
      reqRecord.toAlumnusId !== reporterId ||
      reqRecord.fromStudentId !== input.reportedUserId
    ) {
      throw new forb_erorr(
        'You can only report requests sent to you by this user'
      );
    }
  }

  const reportmade = await prisma.$transaction(async (tx) => {
    await tx.request.updateMany({
      where: {
        fromStudentId: input.reportedUserId,
        toAlumnusId: reporterId,
        status: {
          in: [requeststatus.pending, requeststatus.accepted],
        },
      },
      data: {
        status: requeststatus.blocked,
        respondedAt: new Date(),
      },
    });

    const created = await tx.report.create({
      data: {
        reporterId,
        reportedUserId: input.reportedUserId,
        requestId: input.requestId || null,
        reason: input.reason.trim(),
        status: reportkahaal.open,
      },
    });

    await tx.activity.create({
      data: {
        userId: reporterId,
        eventType: 'user_reported',
        metadataJson: {
          reportId: created.id,
          reportedUserId: input.reportedUserId,
          requestId: input.requestId || null,
        },
      },
    });

    return created;
  });

  return reportmade;
};

const listMyReports = async (
  reporterId: string,
  query: { status?: reportkahaal }
) => {
  return prisma.report.findMany({
    where: {
      reporterId,
      ...(query.status ? { status: query.status } : {}),
    },
    orderBy: { createdAt: 'desc' },
    include: {
      reportedUser: {
        select: {
          id: true,
          name: true,
          rollNo: true,
          batch: true,
          branch: true,
        },
      },
    },
  });
};

export { submitReport, listMyReports };
