import { available_yesorno, user_daayitwa, verify } from '@prisma/client';
import prisma from '../src/config/db';
import { hashPassword } from '../src/utils/password';

const isProduction =
  process.env.nodeenv === 'production' ||
  process.env.NODE_ENV === 'production';

if (isProduction) {
  console.error('Refusing to run seed script in production.');
  process.exit(1);
}

const admin_waale = [
  {
    name: 'TNP Admin',
    collegeEmail: 'tnpadmin@iiitn.ac.in',
    personalEmail: 'tnpadmin.seed@example.com',
    backupEmailVerified: true,
    role: user_daayitwa.admin,
    verificationStatus: verify.verified,
  },
];

const student_rats = [
  {
    name: 'Aarav Sharma',
    rollNo: 'BT23CSE001',
    batch: 2027,
    branch: 'CSE',
    collegeEmail: 'bt23cse001@iiitn.ac.in',
    role: user_daayitwa.student,
    verificationStatus: verify.verified,
  },
  {
    name: 'Priya Verma',
    rollNo: 'BT22ECE014',
    batch: 2026,
    branch: 'ECE',
    collegeEmail: 'bt22ece014@iiitn.ac.in',
    role: user_daayitwa.student,
    verificationStatus: verify.verified,
  },
];

const alumni_rats = [
  {
    name: 'Rohan Deshmukh',
    rollNo: 'BT20CSE012',
    batch: 2024,
    branch: 'CSE',
    collegeEmail: 'bt20cse012@iiitn.ac.in',
    personalEmail: 'rohan.deshmukh.seed@example.com',
    backupEmailVerified: true,
    phone: '+919000000001',
    role: user_daayitwa.guzrahuastudent,
    verificationStatus: verify.verified,
    profile: {
      company: 'Google',
      role: 'Software Engineer',
      city: 'Bengaluru',
      linkedinUrl: 'https://www.linkedin.com/in/rohan-deshmukh-seed',
      openToReferrals: true,
      availability: available_yesorno.open,
      helpTags: [
        'Resume Reviews',
        'Placement Preparation',
        'Open for Hiring',
      ],
      monthlyCap: 5,
    },
  },
  {
    name: 'Ananya Kulkarni',
    rollNo: 'BT19CSE045',
    batch: 2023,
    branch: 'CSE',
    collegeEmail: 'bt19cse045@iiitn.ac.in',
    personalEmail: 'ananya.kulkarni.seed@example.com',
    backupEmailVerified: true,
    phone: '+919000000002',
    role: user_daayitwa.guzrahuastudent,
    verificationStatus: verify.verified,
    profile: {
      company: 'Microsoft',
      role: 'SDE-2',
      city: 'Hyderabad',
      higherStudies: 'MS in CS',
      linkedinUrl: 'https://www.linkedin.com/in/ananya-kulkarni-seed',
      openToReferrals: true,
      availability: available_yesorno.open,
      helpTags: [
        'Higher Studies',
        'Domain / Career Switch',
        'Startups & Entrepreneurship',
      ],
      monthlyCap: 4,
    },
  },
];

async function seeddb(): Promise<void> {
  if (
    process.env.nodeenv === 'production' ||
    process.env.NODE_ENV === 'production'
  ) {
    throw new Error('Seed script must never run in production.');
  }

  const devPasswordHash = await hashPassword('DevSeed@123');

  for (const admin of admin_waale) {
    await prisma.user.upsert({
      where: { collegeEmail: admin.collegeEmail },
      update: admin,
      create: admin,
    });
  }

  for (const stu of student_rats) {
    await prisma.user.upsert({
      where: { collegeEmail: stu.collegeEmail },
      update: { ...stu, passwordHash: devPasswordHash },
      create: { ...stu, passwordHash: devPasswordHash },
    });
  }

  for (const alum of alumni_rats) {
    const { profile, ...userData } = alum;
    const savedUser = await prisma.user.upsert({
      where: { personalEmail: userData.personalEmail },
      update: { ...userData, passwordHash: devPasswordHash },
      create: { ...userData, passwordHash: devPasswordHash },
    });

    await prisma.alumni_profile.upsert({
      where: { userId: savedUser.id },
      update: profile,
      create: {
        userId: savedUser.id,
        ...profile,
      },
    });
  }

  console.log('Database seeded successfully (development only)');
}

seeddb()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
