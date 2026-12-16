import {
  available_yesorno,
  Prisma,
  requeststatus,
  requesttype,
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
import { lock_chats } from '../../ai/chatlocker';
import { deletespam } from '../../ai/spam_dhundh';

const reqexpiry = 7;

const coolsec = 30 * 24 * 60 * 60;

const coolkey = (studentId: string, alumnusId: string): string => {
  return `cooldown:request:${studentId}:${alumnusId}`;
};

const precheck = async (input: {
  toAlumnusId?: string;
  type: requesttype;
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
    type: input.type,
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
    type: requesttype;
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

  const blockedRecord = await prisma.request.findFirst({
    where: {
      fromStudentId: studentId,
      toAlumnusId: input.toAlumnusId,
      status: requeststatus.blocked,
    },
  });

  const blockReport = await prisma.report.findFirst({
    where: {
      reporterId: input.toAlumnusId,
      reportedUserId: studentId,
    },
  });

  if (blockedRecord || blockReport) {
    throw new forb_erorr('You are blocked from requesting this alumnus');
  }

  const existingPending = await prisma.request.findFirst({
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

  const existingAccepted = await prisma.request.findFirst({
    where: {
      fromStudentId: studentId,
      toAlumnusId: input.toAlumnusId,
      status: requeststatus.accepted,
    },
  });

  if (existingAccepted) {
    throw new conflict_error(
      'Chat is already unlocked with this alumnus'
    );
  }

  const cooldownActive = await redis.get(coolkey(studentId, input.toAlumnusId));
  if (cooldownActive) {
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

  const expiresAt = new Date(Date.now() + reqexpiry * 24 * 60 * 60 * 1000);

  const created = await prisma.request.create({
    data: {
      fromStudentId: studentId,
      toAlumnusId: input.toAlumnusId,
      type: input.type,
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

  await prisma.activity.create({
    data: {
      userId: studentId,
      eventType: 'request_created',
      metadataJson: {
        requestId: created.id,
        toAlumnusId: input.toAlumnusId,
        type: input.type,
      },
    },
  });

  return created;
};

const listsent = async (
  studentId: string,
  query: { status?: requeststatus }
) => {
  return prisma.request.findMany({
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
};

const listrec = async (
  alumnusId: string,
  query: { status?: requeststatus }
) => {
  return prisma.request.findMany({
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
};

const accept = async (alumnusId: string, requestId: string) => {
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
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

    if (existing.expiresAt < now) {
      await tx.request.update({
        where: { id: requestId },
        data: { status: requeststatus.expired },
      });
      await redis.set(
        coolkey(existing.fromStudentId, alumnusId),
        '1',
        'EX',
        coolsec
      );
      throw new bad_error('This request has expired');
    }

    const profile = await tx.alumni_profile.findUnique({
      where: { userId: alumnusId },
    });

    if (profile && profile.monthlyAcceptedCount >= profile.monthlyCap) {
      throw new bad_error('Monthly request acceptance cap reached');
    }

    if (profile) {
      await tx.alumni_profile.update({
        where: { userId: alumnusId },
        data: { monthlyAcceptedCount: { increment: 1 } },
      });
    } else {
      await tx.alumni_profile.create({
        data: {
          userId: alumnusId,
          monthlyAcceptedCount: 1,
        },
      });
    }

    const acceptedRequest = await tx.request.update({
      where: { id: requestId },
      data: {
        status: requeststatus.accepted,
        respondedAt: now,
      },
    });

    const responseHours =
      (now.getTime() - existing.createdAt.getTime()) / (1000 * 60 * 60);

    await tx.activity.create({
      data: {
        userId: alumnusId,
        eventType: 'request_accepted',
        metadataJson: {
          requestId,
          fromStudentId: existing.fromStudentId,
          type: existing.type,
          responseHours: Number(responseHours.toFixed(2)),
          respondedWithin24h: responseHours <= 24,
        },
      },
    });

    return acceptedRequest;
  });

  return updated;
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

  return updated;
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
