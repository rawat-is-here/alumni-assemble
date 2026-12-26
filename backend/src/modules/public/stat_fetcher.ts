import { user_daayitwa, verify } from '@prisma/client';
import prisma from '../../config/db';

const MIN_GROUP_SIZE = 5;

const applyThreshold = <K extends string>(
  rows: Array<{ label: string | number; count: number }>,
  key: K
): Array<Record<K, string | number> & { count: number }> => {
  const visible: Array<Record<K, string | number> & { count: number }> = [];
  let othersCount = 0;

  for (const row of rows) {
    if (row.count >= MIN_GROUP_SIZE) {
      visible.push({ [key]: row.label, count: row.count } as Record<
        K,
        string | number
      > & { count: number });
    } else {
      othersCount += row.count;
    }
  }

  if (othersCount >= MIN_GROUP_SIZE) {
    visible.push({ [key]: 'Others', count: othersCount } as Record<
      K,
      string | number
    > & { count: number });
  }

  return visible;
};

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
    }),
  ]);

  const batch_count = applyThreshold(
    rawBatches
      .filter((item): item is typeof item & { batch: number } => item.batch !== null)
      .map((item) => ({ label: item.batch, count: item._count.id })),
    'batch'
  );

  const top_comp = applyThreshold(
    rawCompanies
      .filter((item): item is typeof item & { company: string } => item.company !== null)
      .map((item) => ({ label: item.company, count: item._count.company })),
    'company'
  );

  const city_breakdown = applyThreshold(
    rawCities
      .filter((item): item is typeof item & { city: string } => item.city !== null)
      .map((item) => ({ label: item.city, count: item._count.city })),
    'city'
  );

  const high_study_breakdown = applyThreshold(
    rawHigherStudies
      .filter(
        (item): item is typeof item & { higherStudies: string } =>
          item.higherStudies !== null
      )
      .map((item) => ({
        label: item.higherStudies,
        count: item._count.higherStudies,
      })),
    'program'
  );

  return {
    ache_wale_alumni,
    batch_count,
    top_comp,
    city_breakdown,
    high_study_breakdown,
  };
};

export { MIN_GROUP_SIZE, applyThreshold, fetch_dashstats };
