import { user_daayitwa, verify } from '@prisma/client';
import prisma from '../../config/db';

const fetch_dashstats = async () => {
  const verifiedAlumniFilter = {
    role: user_daayitwa.guzrahuastudent,
    verificationStatus: verify.verified,
    isSuspended: false,
  };

  const [
    ache_wale_alumni,
    rawBatches,
    rawCompanies,
    rawCities,
    rawHigherStudies,
  ] = await Promise.all([
    prisma.user.count({
      where: verifiedAlumniFilter,
    }),
    prisma.user.groupBy({
      by: ['batch'],
      where: {
        ...verifiedAlumniFilter,
        batch: { not: null },
      },
      _count: { id: true },
      orderBy: { batch: 'desc' },
    }),
    prisma.alumni_profile.groupBy({
      by: ['company'],
      where: {
        company: { not: null },
        user: verifiedAlumniFilter,
      },
      _count: { company: true },
      orderBy: {
        _count: {
          company: 'desc',
        },
      },
      take: 10,
    }),
    prisma.alumni_profile.groupBy({
      by: ['city'],
      where: {
        city: { not: null },
        user: verifiedAlumniFilter,
      },
      _count: { city: true },
      orderBy: {
        _count: {
          city: 'desc',
        },
      },
      take: 10,
    }),
    prisma.alumni_profile.groupBy({
      by: ['higherStudies'],
      where: {
        higherStudies: { not: null },
        user: verifiedAlumniFilter,
      },
      _count: { higherStudies: true },
      orderBy: {
        _count: {
          higherStudies: 'desc',
        },
      },
      take: 10,
    }),
  ]);

  const batch_count = rawBatches.map((item) => ({
    batch: item.batch,
    count: item._count.id,
  }));

  const top_comp = rawCompanies.map((item) => ({
    company: item.company,
    count: item._count.company,
  }));

  const city_breakdown = rawCities.map((item) => ({
    city: item.city,
    count: item._count.city,
  }));

  const high_study_breakdown = rawHigherStudies.map((item) => ({
    program: item.higherStudies,
    count: item._count.higherStudies,
  }));

  return {
    ache_wale_alumni,
    batch_count,
    top_comp,
    city_breakdown,
    high_study_breakdown,
  };
};

export { fetch_dashstats };
