import { z } from 'zod';

const LINKEDIN_PROFILE_REGEX =
  /^https?:\/\/(www\.)?linkedin\.com\/in\/[A-Za-z0-9._%-]+\/?$/i;

const STUDENT_ROLL_REGEX = /^([a-z]{2})(\d{2})([a-z]{2,4})(\d{2,4})$/i;

const isValidLinkedinProfileUrl = (url: string): boolean => {
  return LINKEDIN_PROFILE_REGEX.test(url.trim());
};

const linkedinUrlSchema = z
  .string()
  .trim()
  .refine(isValidLinkedinProfileUrl, {
    message: 'LinkedIn URL must be a valid linkedin.com/in/ profile URL',
  });

const isCollegeEmail = (email: string, domain: string): boolean => {
  const normalized = email.trim().toLowerCase();
  const normalizedDomain = domain.trim().toLowerCase();
  return normalized.endsWith(`@${normalizedDomain}`);
};

const parseStudentCollegeEmail = (
  email: string,
  domain: string
): { rollNo: string; batch: number; branch: string } | null => {
  const normalized = email.trim().toLowerCase();
  const normalizedDomain = domain.trim().toLowerCase();

  if (!normalized.endsWith(`@${normalizedDomain}`)) {
    return null;
  }

  const local = normalized.slice(0, -(normalizedDomain.length + 1));
  const match = STUDENT_ROLL_REGEX.exec(local);
  if (!match) {
    return null;
  }

  const admissionYear = 2000 + Number(match[2]);
  return {
    rollNo: local.toUpperCase(),
    batch: admissionYear + 4,
    branch: match[3].toUpperCase(),
  };
};

export {
  LINKEDIN_PROFILE_REGEX,
  STUDENT_ROLL_REGEX,
  isValidLinkedinProfileUrl,
  linkedinUrlSchema,
  isCollegeEmail,
  parseStudentCollegeEmail,
};
