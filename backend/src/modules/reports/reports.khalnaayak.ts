import { reportkahaal, requeststatus, user_daayitwa } from '@prisma/client';
import prisma from '../../config/db';
import { bad_error, forb_erorr, notf_error } from '../../utils/errors';
import { evictUsersFromChatRooms } from '../chat/chat.khalnaayak';

const submitReport = async (
  reporterId: string,
  reporterRole: user_daayitwa,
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

  const allowedPair =
    (reporterRole === user_daayitwa.student &&
      targetuser.role === user_daayitwa.guzrahuastudent) ||
    (reporterRole === user_daayitwa.guzrahuastudent &&
      targetuser.role === user_daayitwa.student);

  if (!allowedPair) {
    throw new forb_erorr(
      'Students can report alumni and alumni can report students only'
    );
  }

  if (input.requestId) {
    const reqRecord = await prisma.request.findUnique({
      where: { id: input.requestId },
    });

    if (!reqRecord) {
      throw new notf_error('Referenced request not found');
    }

    const isParticipantPair =
      (reqRecord.toAlumnusId === reporterId &&
        reqRecord.fromStudentId === input.reportedUserId) ||
      (reqRecord.fromStudentId === reporterId &&
        reqRecord.toAlumnusId === input.reportedUserId);

    if (!isParticipantPair) {
      throw new forb_erorr(
        'You can only report requests between you and this user'
      );
    }
  }

  const { reportmade, affectedRequestIds } = await prisma.$transaction(
    async (tx) => {
      const affectedRequests = await tx.request.findMany({
        where: {
          OR: [
            { fromStudentId: input.reportedUserId, toAlumnusId: reporterId },
            { fromStudentId: reporterId, toAlumnusId: input.reportedUserId },
          ],
          status: {
            in: [requeststatus.pending, requeststatus.accepted],
          },
        },
        select: { id: true },
      });

      if (affectedRequests.length > 0) {
        await tx.request.updateMany({
          where: {
            id: { in: affectedRequests.map((r) => r.id) },
          },
          data: {
            status: requeststatus.blocked,
            respondedAt: new Date(),
          },
        });
      }

      await tx.block.upsert({
        where: {
          blockerId_blockedId: {
            blockerId: reporterId,
            blockedId: input.reportedUserId,
          },
        },
        update: {},
        create: {
          blockerId: reporterId,
          blockedId: input.reportedUserId,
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

      return {
        reportmade: created,
        affectedRequestIds: affectedRequests.map((r) => r.id),
      };
    }
  );

  // Evict both users (especially the blocked user) from those Socket.io chat rooms immediately
  if (affectedRequestIds.length > 0) {
    evictUsersFromChatRooms(affectedRequestIds, [
      input.reportedUserId,
      reporterId,
    ]);
  }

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
          batch: true,
          branch: true,
          role: true,
        },
      },
    },
  });
};

const listMyBlocks = async (blockerId: string) => {
  return prisma.block.findMany({
    where: { blockerId },
    orderBy: { createdAt: 'desc' },
    include: {
      blocked: {
        select: {
          id: true,
          name: true,
          batch: true,
          branch: true,
          role: true,
        },
      },
    },
  });
};

const unblockUser = async (blockerId: string, blockedUserId: string) => {
  const existing = await prisma.block.findUnique({
    where: {
      blockerId_blockedId: {
        blockerId,
        blockedId: blockedUserId,
      },
    },
  });

  if (!existing) {
    throw new notf_error('No active block found for this user');
  }

  await prisma.$transaction(async (tx) => {
    await tx.block.delete({
      where: {
        blockerId_blockedId: {
          blockerId,
          blockedId: blockedUserId,
        },
      },
    });

    await tx.activity.create({
      data: {
        userId: blockerId,
        eventType: 'user_unblocked',
        metadataJson: {
          blockedUserId,
        },
      },
    });
  });

  return { unblocked: true, blockedUserId };
};

export { submitReport, listMyReports, listMyBlocks, unblockUser };
