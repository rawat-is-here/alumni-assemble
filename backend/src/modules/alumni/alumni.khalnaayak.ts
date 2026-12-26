import {
  available_yesorno,
  Prisma,
  user_daayitwa,
  verify,
} from '@prisma/client';
import prisma from '../../config/db';
import { forb_erorr, notf_error } from '../../utils/errors';

export interface dirfilters {
  q?: string;
  company?: string;
  role?: string;
  city?: string;
  batch?: number | string;
  branch?: string;
  helpTag?: string;
  openToReferrals?: boolean | string;
  availability?: available_yesorno;
  page?: number | string;
  limit?: number | string;
}

const alumni_select = {
  id: true,
  name: true,
  batch: true,
  branch: true,
  alumniProfile: {
    select: {
      id: true,
      company: true,
      role: true,
      city: true,
      higherStudies: true,
      linkedinUrl: true,
      openToReferrals: true,
      availability: true,
      helpTags: true,
      monthlyCap: true,
      monthlyAcceptedCount: true,
    },
  },
} satisfies Prisma.userSelect;

const listdir = async (filters: dirfilters) => {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 20));
  const skip = (page - 1) * limit;

  const profileFilter: Prisma.alumni_profileWhereInput = {};

  if (filters.company) {
    profileFilter.company = {
      contains: String(filters.company).trim(),
      mode: 'insensitive',
    };
  }

  if (filters.role) {
    profileFilter.role = {
      contains: String(filters.role).trim(),
      mode: 'insensitive',
    };
  }

  if (filters.city) {
    profileFilter.city = {
      contains: String(filters.city).trim(),
      mode: 'insensitive',
    };
  }

  if (filters.helpTag) {
    profileFilter.helpTags = {
      has: String(filters.helpTag).trim(),
    };
  }

  if (filters.openToReferrals !== undefined) {
    const boolVal =
      typeof filters.openToReferrals === 'boolean'
        ? filters.openToReferrals
        : String(filters.openToReferrals).toLowerCase() === 'true';
    profileFilter.openToReferrals = boolVal;
  }

  if (filters.availability) {
    profileFilter.availability = filters.availability;
  }

  const wherefill: Prisma.userWhereInput = {
    role: user_daayitwa.guzrahuastudent,
    verificationStatus: verify.verified,
    isSuspended: false,
    ...(filters.batch ? { batch: Number(filters.batch) } : {}),
    ...(filters.branch
      ? { branch: { equals: String(filters.branch).trim(), mode: 'insensitive' } }
      : {}),
    ...(Object.keys(profileFilter).length > 0
      ? { alumniProfile: { is: profileFilter } }
      : {}),
  };

  if (filters.q && String(filters.q).trim()) {
    const q = String(filters.q).trim();
    wherefill.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { alumniProfile: { is: { company: { contains: q, mode: 'insensitive' } } } },
      { alumniProfile: { is: { role: { contains: q, mode: 'insensitive' } } } },
      { alumniProfile: { is: { city: { contains: q, mode: 'insensitive' } } } },
    ];
  }

  const [total, rawItems] = await Promise.all([
    prisma.user.count({ where: wherefill }),
    prisma.user.findMany({
      where: wherefill,
      select: alumni_select,
      skip,
      take: limit,
      orderBy: [
        { alumniProfile: { openToReferrals: 'desc' } },
        { name: 'asc' },
      ],
    }),
  ]);

  const items = rawItems.map(({ alumniProfile, ...rest }) => ({
    ...rest,
    profile_alumni: alumniProfile,
  }));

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

const getprofileid = async (alumnusId: string) => {
  const found = await prisma.user.findFirst({
    where: {
      id: alumnusId,
      role: user_daayitwa.guzrahuastudent,
      verificationStatus: verify.verified,
      isSuspended: false,
    },
    select: alumni_select,
  });

  if (!found) {
    throw new notf_error('Verified alumnus profile not found');
  }

  const { alumniProfile, ...rest } = found;
  return {
    ...rest,
    profile_alumni: alumniProfile,
  };
};

const updateprofile = async (
  userId: string,
  input: {
    name?: string;
    company?: string;
    role?: string;
    city?: string;
    higherStudies?: string | null;
    linkedinUrl?: string | null;
    helpTags?: string[];
    monthlyCap?: number;
    availability?: available_yesorno;
    openToReferrals?: boolean;
  }
) => {
  if (input.name !== undefined) {
    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { verificationStatus: true },
    });
    if (existingUser?.verificationStatus === verify.verified) {
      throw new forb_erorr('Verified users cannot change their name');
    }
    if (input.name.trim()) {
      await prisma.user.update({
        where: { id: userId },
        data: { name: input.name.trim() },
      });
    }
  }

  const profileData = {
    ...(input.company !== undefined ? { company: input.company.trim() } : {}),
    ...(input.role !== undefined ? { role: input.role.trim() } : {}),
    ...(input.city !== undefined ? { city: input.city.trim() } : {}),
    ...(input.higherStudies !== undefined
      ? { higherStudies: input.higherStudies?.trim() || null }
      : {}),
    ...(input.linkedinUrl !== undefined
      ? { linkedinUrl: input.linkedinUrl?.trim() || null }
      : {}),
    ...(input.helpTags !== undefined ? { helpTags: input.helpTags } : {}),
    ...(input.monthlyCap !== undefined ? { monthlyCap: input.monthlyCap } : {}),
    ...(input.availability !== undefined
      ? { availability: input.availability }
      : {}),
    ...(input.openToReferrals !== undefined
      ? { openToReferrals: input.openToReferrals }
      : {}),
  };

  return prisma.alumni_profile.upsert({
    where: { userId },
    update: profileData,
    create: {
      userId,
      ...profileData,
    },
  });
};

const togglereff = async (
  userId: string,
  input: { openToReferrals: boolean; company?: string }
) => {
  return prisma.alumni_profile.upsert({
    where: { userId },
    update: {
      openToReferrals: input.openToReferrals,
      ...(input.company?.trim() ? { company: input.company.trim() } : {}),
    },
    create: {
      userId,
      openToReferrals: input.openToReferrals,
      ...(input.company?.trim() ? { company: input.company.trim() } : {}),
    },
  });
};

const updateavail = async (
  userId: string,
  input: { availability: available_yesorno; monthlyCap?: number }
) => {
  return prisma.alumni_profile.upsert({
    where: { userId },
    update: {
      availability: input.availability,
      ...(input.monthlyCap !== undefined ? { monthlyCap: input.monthlyCap } : {}),
    },
    create: {
      userId,
      availability: input.availability,
      ...(input.monthlyCap !== undefined ? { monthlyCap: input.monthlyCap } : {}),
    },
  });
};

export {
  alumni_select,
  listdir,
  getprofileid,
  updateprofile,
  togglereff,
  updateavail,
};
