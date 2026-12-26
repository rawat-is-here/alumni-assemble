import { Prisma, requeststatus } from '@prisma/client';
import { Server } from 'socket.io';
import prisma from '../../config/db';
import {
  app_ka_error,
  bad_error,
  forb_erorr,
  notf_error,
} from '../../utils/errors';
import { fromRequestType } from '../../utils/topics';
import { localSpamCheck } from '../../ai/spam_dhundh';
import { checkRateLimit } from '../../middleware/ratelimit';

let sendmessnew_emitter: Server | null = null;

const bindSocketServer = (io: Server): void => {
  sendmessnew_emitter = io;
};

const evictUsersFromChatRooms = (
  requestIds: string[],
  userIds: string[]
): void => {
  if (!sendmessnew_emitter || requestIds.length === 0 || userIds.length === 0) {
    return;
  }

  for (const userId of userIds) {
    for (const requestId of requestIds) {
      sendmessnew_emitter
        .in(`user:${userId}`)
        .socketsLeave(`chat:${requestId}`);
    }
  }
};

const chat_ok = async (userId: string, requestId: string) => {
  const found = await prisma.request.findUnique({
    where: { id: requestId },
    include: {
      fromStudent: {
        select: { id: true, isSuspended: true },
      },
      toAlumnus: {
        select: { id: true, isSuspended: true },
      },
    },
  });

  if (!found) {
    throw new notf_error('Conversation not found');
  }

  if (found.fromStudentId !== userId && found.toAlumnusId !== userId) {
    throw new forb_erorr('You are not a participant in this conversation');
  }

  if (found.status !== requeststatus.accepted) {
    throw new forb_erorr('Chat is locked until the request is accepted');
  }

  if (found.fromStudent.isSuspended || found.toAlumnus.isSuspended) {
    throw new forb_erorr('Conversation is unavailable due to account suspension');
  }

  const activeBlock = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: found.fromStudentId, blockedId: found.toAlumnusId },
        { blockerId: found.toAlumnusId, blockedId: found.fromStudentId },
      ],
    },
    select: { id: true },
  });

  if (activeBlock) {
    throw new forb_erorr('Conversation is unavailable due to a block');
  }

  return found;
};

const listconv = async (userId: string) => {
  const conversations = await prisma.request.findMany({
    where: {
      status: requeststatus.accepted,
      OR: [{ fromStudentId: userId }, { toAlumnusId: userId }],
    },
    orderBy: { updatedAt: 'desc' },
    include: {
      fromStudent: {
        select: {
          id: true,
          name: true,
          rollNo: true,
          batch: true,
          branch: true,
        },
      },
      toAlumnus: {
        select: {
          id: true,
          name: true,
          batch: true,
          branch: true,
          alumniProfile: {
            select: {
              company: true,
              role: true,
              city: true,
            },
          },
        },
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          senderId: true,
          body: true,
          createdAt: true,
        },
      },
    },
  });

  return conversations.map(({ messages, ...conv }) => ({
    id: conv.id,
    type: fromRequestType(conv.type),
    updatedAt: conv.updatedAt,
    fromStudent: conv.fromStudent,
    toAlumnus: conv.toAlumnus,
    lastMessage: messages[0] || null,
  }));
};

const getmess = async (
  userId: string,
  requestId: string,
  query: { limit?: number | string; before?: string }
) => {
  await chat_ok(userId, requestId);

  const limit = Math.min(100, Math.max(1, Number(query.limit) || 30));

  const rawMessages = await prisma.message_hist.findMany({
    where: {
      requestId,
      ...(query.before
        ? { createdAt: { lt: new Date(String(query.before)) } }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      requestId: true,
      senderId: true,
      body: true,
      createdAt: true,
    },
  });

  return {
    requestId,
    messages: rawMessages.reverse(),
  };
};

const sendmess = async (
  userId: string,
  requestId: string,
  body: string
) => {
  await chat_ok(userId, requestId);

  // Shared 30/minute per-user limit for BOTH REST and Socket.io chat messages
  const rate = await checkRateLimit('msg', userId, 60, 30);
  if (!rate.allowed) {
    throw new app_ka_error(
      'Too many messages sent. Limit is 30 messages per minute.',
      429
    );
  }

  const trimmed = body.trim();
  if (!trimmed) {
    throw new bad_error('Message body cannot be empty');
  }

  // Local spam rules only — never call an external AI for chat messages
  const chatspamres = await localSpamCheck(userId, trimmed);
  if (chatspamres.flag) {
    await prisma.activity.create({
      data: {
        userId,
        eventType: 'chat_spam_flagged',
        metadataJson: {
          requestId,
          spamscore: chatspamres.spamscore,
          reason: chatspamres.reason,
        } as Prisma.InputJsonValue,
      },
    });
    throw new bad_error(
      'Message was flagged by anti-spam protection',
      chatspamres.reason
    );
  }

  const savedMessage = await prisma.$transaction(async (tx) => {
    const created = await tx.message_hist.create({
      data: {
        requestId,
        senderId: userId,
        body: trimmed,
      },
      select: {
        id: true,
        requestId: true,
        senderId: true,
        body: true,
        createdAt: true,
      },
    });

    await tx.request.update({
      where: { id: requestId },
      data: { updatedAt: new Date() },
    });

    return created;
  });

  if (sendmessnew_emitter) {
    sendmessnew_emitter.to(`chat:${requestId}`).emit('message:new', savedMessage);
  }

  return savedMessage;
};

export {
  bindSocketServer,
  evictUsersFromChatRooms,
  chat_ok,
  listconv,
  getmess,
  sendmess,
};
