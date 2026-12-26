import {
  available_yesorno,
  Prisma,
  requeststatus,
  user_daayitwa,
  verify,
} from '@prisma/client';
import prisma from '../../config/db';
import redis from '../../config/redis_ke_listeners';
import {
  bad_error,
  conflict_error,
  forb_erorr,
  notf_error,
} from '../../utils/errors';
import { HelpTopic, fromRequestType, toRequestType } from '../../utils/topics';
import { lock_chats } from '../../ai/chatlocker';
import { deletespam } from '../../ai/spam_dhundh';

const reqexpiry = 7;

const coolsec = 30 * 24 * 60 * 60;

const coolkey = (studentId: string, alumnusId: string): string => {
  return `cooldown:request:${studentId}:${alumnusId}`;
};

const serializeRequest = <T extends { type: Parameters<typeof fromRequestType>[0] }>(
  req: T
) => ({
  ...req,
  type: fromRequestType(req.type),
});

const precheck = async (input: {
  toAlumnusId?: string;
  type: HelpTopic;
  note: string;
  tar_comp?: string;
  tar_role?: string;
}) => {
  const profile = input.toAlumnusId
    ? await prisma.alumni_profile.findUnique({
        where: { userId: input.toAlumnusId },
        select: { helpTags: true, company: true },
      })
    : null;

  return lock_chats({
    type: toRequestType(input.type),
    note: input.note,
    tar_comp: input.tar_comp || profile?.company || undefined,
    tar_role: input.tar_role,
    sen_tags: profile?.helpTags,
  });
};

const createreq = async (
  studentId: string,
  input: {
    toAlumnusId: string;
    type: HelpTopic;
    note: string;
    tar_comp?: string;
    tar_role?: string;
    resumeUrl?: string;
  }
) => {
  if (studentId === input.toAlumnusId) {
    throw new bad_error('You cannot send a request to yourself');
  }

  const alumnus = await prisma.user.findFirst({
    where: {
      id: input.toAlumnusId,
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.verified,
      isSuspended: false,
    },
    include: { alumniProfile: true },
  });

  if (!alumnus) {
    throw new notf_error('Verified alumnus not found');
  }

  if (
    alumnus.alumniProfile &&
    alumnus.alumniProfile.availability !== available_yesorno.open
  ) {
    throw new bad_error('This alumnus is currently not accepting new requests');
  }

  if (
    alumnus.alumniProfile &&
    alumnus.alumniProfile.monthlyAcceptedCount >=
      alumnus.alumniProfile.monthlyCap
  ) {
    throw new bad_error('This alumnus has reached their monthly request cap');
  }

  const activeBlock = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: input.toAlumnusId, blockedId: studentId },
        { blockerId: studentId, blockedId: input.toAlumnusId },
      ],
    },
    select: { id: true },
  });

  if (activeBlock) {
    throw new forb_erorr('You are blocked from requesting this alumnus');
  }

  const redisCooldownActive = await redis.get(
    coolkey(studentId, input.toAlumnusId)
  );
  if (redisCooldownActive) {
    throw new conflict_error(
      'A 30-day cooldown is active before you can request this alumnus again'
    );
  }

  const spamres = await deletespam(studentId, input.note);
  if (spamres.flag) {
    await prisma.activity.create({
      data: {
        userId: studentId,
        eventType: 'request_spam_flagged',
        metadataJson: {
          toAlumnusId: input.toAlumnusId,
          spamscore: spamres.spamscore,
          reason: spamres.reason,
          checkflood: spamres.checkflood,
        } as Prisma.InputJsonValue,
      },
    });
    throw new bad_error(
      'Request was flagged by anti-spam protection',
      spamres.reason
    );
  }

  const reqTypeEnum = toRequestType(input.type);
  const cooldownCutoff = new Date(Date.now() - coolsec * 1000);
  const expiresAt = new Date(Date.now() + reqexpiry * 24 * 60 * 60 * 1000);

  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      const existingPending = await tx.request.findFirst({
        where: {
          fromStudentId: studentId,
          toAlumnusId: input.toAlumnusId,
          status: requeststatus.pending,
        },
      });

      if (existingPending) {
        throw new conflict_error(
          'You already have a pending request with this alumnus'
        );
      }

      const existingAccepted = await tx.request.findFirst({
        where: {
          fromStudentId: studentId,
          toAlumnusId: input.toAlumnusId,
          status: requeststatus.accepted,
        },
      });

      if (existingAccepted) {
        throw new conflict_error('Chat is already unlocked with this alumnus');
      }

      // Enforce 30-day cooldown from PostgreSQL, not only Redis
      const recentClosed = await tx.request.findFirst({
        where: {
          fromStudentId: studentId,
          toAlumnusId: input.toAlumnusId,
          status: {
            in: [requeststatus.declined, requeststatus.expired],
          },
          OR: [
            { respondedAt: { gt: cooldownCutoff } },
            { expiresAt: { gt: cooldownCutoff } },
          ],
        },
      });

      if (recentClosed) {
        throw new conflict_error(
          'A 30-day cooldown is active before you can request this alumnus again'
        );
      }

      const saved = await tx.request.create({
        data: {
          fromStudentId: studentId,
          toAlumnusId: input.toAlumnusId,
          type: reqTypeEnum,
          payloadJson: {
            note: input.note.trim(),
            tar_comp: input.tar_comp?.trim() || null,
            tar_role: input.tar_role?.trim() || null,
            resumeUrl: input.resumeUrl?.trim() || null,
          },
          status: requeststatus.pending,
          expiresAt,
        },
      });

      await tx.activity.create({
        data: {
          userId: studentId,
          eventType: 'request_created',
          metadataJson: {
            requestId: saved.id,
            toAlumnusId: input.toAlumnusId,
            type: input.type,
          },
        },
      });

      return saved;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new conflict_error(
        'You already have an active request or chat with this alumnus'
      );
    }
    throw error;
  }

  return serializeRequest(created);
};

const listsent = async (
  studentId: string,
  query: { status?: requeststatus }
) => {
  const rows = await prisma.request.findMany({
    where: {
      fromStudentId: studentId,
      ...(query.status ? { status: query.status } : {}),
    },
    orderBy: { createdAt: 'desc' },
    include: {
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
    },
  });

  return rows.map(serializeRequest);
};

const listrec = async (
  alumnusId: string,
  query: { status?: requeststatus }
) => {
  const rows = await prisma.request.findMany({
    where: {
      toAlumnusId: alumnusId,
      ...(query.status ? { status: query.status } : {}),
    },
    orderBy: { createdAt: 'desc' },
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
    },
  });

  return rows.map(serializeRequest);
};

const accept = async (alumnusId: string, requestId: string) => {
  const now = new Date();

  const txResult = await prisma.$transaction(async (tx) => {
    // Atomically claim the pending, non-expired request first
    const claim = await tx.request.updateMany({
      where: {
        id: requestId,
        toAlumnusId: alumnusId,
        status: requeststatus.pending,
        expiresAt: { gt: now },
      },
      data: {
        status: requeststatus.accepted,
        respondedAt: now,
      },
    });

    if (claim.count === 0) {
      const existing = await tx.request.findUnique({
        where: { id: requestId },
      });

      if (!existing) {
        throw new notf_error('Request not found');
      }

      if (existing.toAlumnusId !== alumnusId) {
        throw new forb_erorr('You cannot act on this request');
      }

      if (existing.status !== requeststatus.pending) {
        throw new bad_error('Only pending requests can be accepted');
      }

      if (existing.expiresAt <= now) {
        await tx.request.updateMany({
          where: {
            id: requestId,
            status: requeststatus.pending,
          },
          data: {
            status: requeststatus.expired,
            respondedAt: now,
          },
        });
        // Return instead of throwing so the expired status COMMITS instead of rolling back!
        return {
          expired: true as const,
          fromStudentId: existing.fromStudentId,
        };
      }

      throw new bad_error('Request could not be accepted');
    }

    // Ensure profile row exists, then atomically increment only if under monthlyCap
    await tx.alumni_profile.upsert({
      where: { userId: alumnusId },
      update: {},
      create: {
        userId: alumnusId,
        monthlyAcceptedCount: 0,
      },
    });

    const capUpdated = await tx.$executeRaw`
      UPDATE "alumni_profile"
      SET "monthlyAcceptedCount" = "monthlyAcceptedCount" + 1
      WHERE "userId" = ${alumnusId}
        AND "monthlyAcceptedCount" < "monthlyCap"
    `;

    if (Number(capUpdated) === 0) {
      throw new bad_error('Monthly request acceptance cap reached');
    }

    const acceptedRequest = await tx.request.findUnique({
      where: { id: requestId },
    });

    if (!acceptedRequest) {
      throw new notf_error('Request not found');
    }

    const responseHours =
      (now.getTime() - acceptedRequest.createdAt.getTime()) / (1000 * 60 * 60);

    await tx.activity.create({
      data: {
        userId: alumnusId,
        eventType: 'request_accepted',
        metadataJson: {
          requestId,
          fromStudentId: acceptedRequest.fromStudentId,
          type: fromRequestType(acceptedRequest.type),
          responseHours: Number(responseHours.toFixed(2)),
          respondedWithin24h: responseHours <= 24,
        },
      },
    });

    return {
      expired: false as const,
      request: acceptedRequest,
    };
  });

  if (txResult.expired) {
    await redis.set(
      coolkey(txResult.fromStudentId, alumnusId),
      '1',
      'EX',
      coolsec
    );
    throw new bad_error('This request has expired');
  }

  return serializeRequest(txResult.request);
};

const decline = async (alumnusId: string, requestId: string) => {
  const existing = await prisma.request.findUnique({
    where: { id: requestId },
  });

  if (!existing) {
    throw new notf_error('Request not found');
  }

  if (existing.toAlumnusId !== alumnusId) {
    throw new forb_erorr('You cannot act on this request');
  }

  if (existing.status !== requeststatus.pending) {
    throw new bad_error('Only pending requests can be declined');
  }

  const now = new Date();
  const updated = await prisma.request.update({
    where: { id: requestId },
    data: {
      status: requeststatus.declined,
      respondedAt: now,
    },
  });

  await redis.set(
    coolkey(existing.fromStudentId, alumnusId),
    '1',
    'EX',
    coolsec
  );

  await prisma.activity.create({
    data: {
      userId: alumnusId,
      eventType: 'request_declined',
      metadataJson: {
        requestId,
        fromStudentId: existing.fromStudentId,
      },
    },
  });

  return serializeRequest(updated);
};

export {
  reqexpiry,
  coolsec,
  coolkey,
  precheck,
  createreq,
  listsent,
  listrec,
  accept,
  decline,
};
