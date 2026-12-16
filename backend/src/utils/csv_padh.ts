import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { app_ka_error } from './errors';

export interface csvrow {
  rollNo: string;
  name: string;
  batch: number;
  branch: string;
  cmail: string | null;
  cphone: string | null;
}

export interface csvresult {
  records: csvrow[];
  errors: Array<{ row: number; message: string }>;
}

const csvrow_schema = z.object({
  rollNo: z
    .string()
    .trim()
    .min(1)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(1),
  batch: z.coerce.number().int().min(2000).max(2100),
  branch: z
    .string()
    .trim()
    .min(1)
    .transform((v) => v.toUpperCase()),
  cmail: z.preprocess(
    (v) => {
      if (typeof v !== 'string') return v ?? null;
      const t = v.trim();
      return t === '' ? null : t.toLowerCase();
    },
    z.string().email().nullable()
  ),
  cphone: z.preprocess(
    (v) => {
      if (typeof v !== 'string') return v ?? null;
      const t = v.trim();
      return t === '' ? null : t;
    },
    z.string().min(7).max(20).nullable()
  ),
});

const parsemulti = (buffer: Buffer): csvresult => {
  if (!buffer || buffer.length === 0) {
    throw new app_ka_error('CSV file is empty', 400);
  }

  let rawRows: Array<Record<string, string>>;
  try {
    rawRows = parse(buffer.toString('utf8'), {
      columns: (headers: string[]) =>
        headers.map((h) => h.trim().toLowerCase()),
      skip_empty_lines: true,
      trim: true,
      bom: true,
    }) as Array<Record<string, string>>;
  } catch {
    throw new app_ka_error('Invalid CSV format', 400);
  }

  const deduped = new Map<string, csvrow>();
  const errors: Array<{ row: number; message: string }> = [];

  rawRows.forEach((raw, index) => {
    const contactOnRecord = raw.contact_on_record ?? '';
    const inferredMail = contactOnRecord.includes('@') ? contactOnRecord : null;
    const inferredPhone =
      contactOnRecord && !contactOnRecord.includes('@')
        ? contactOnRecord
        : null;

    const normalized = {
      rollNo: raw.rollno ?? raw.roll_no ?? raw.roll ?? '',
      name: raw.name ?? raw.full_name ?? '',
      batch: raw.batch ?? '',
      branch: raw.branch ?? '',
      cmail: raw.cmail ?? raw.contact_email ?? raw.email ?? inferredMail,
      cphone: raw.cphone ?? raw.contact_phone ?? raw.phone ?? inferredPhone,
    };

    const parsed = csvrow_schema.safeParse(normalized);
    if (!parsed.success) {
      errors.push({
        row: index + 2,
        message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      });
      return;
    }

    deduped.set(parsed.data.rollNo, parsed.data);
  });

  return {
    records: Array.from(deduped.values()),
    errors,
  };
};

export { csvrow_schema, parsemulti };
