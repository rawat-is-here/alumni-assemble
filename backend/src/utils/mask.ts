const makemeail = (email?: string | null): string | null => {
  if (!email) {
    return null;
  }
  const trimmed = email.trim();
  if (!trimmed) {
    return null;
  }

  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0 || atIndex === trimmed.length - 1) {
    return null;
  }

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);

  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }

  const stars = '*'.repeat(Math.min(local.length - 2, 5));
  return `${local[0]}${stars}${local[local.length - 1]}@${domain}`;
};

const mmaskphone = (phone?: string | null): string | null => {
  if (!phone) {
    return null;
  }
  const cleaned = phone.trim();
  if (!cleaned) {
    return null;
  }

  if (cleaned.length <= 4) {
    return '*'.repeat(cleaned.length);
  }

  return `${'*'.repeat(cleaned.length - 4)}${cleaned.slice(-4)}`;
};

const maskrecord = (record: {
  cmail?: string | null;
  cphone?: string | null;
}): { maskedEmail: string | null; maskedPhone: string | null } => {
  return {
    maskedEmail: makemeail(record.cmail),
    maskedPhone: mmaskphone(record.cphone),
  };
};

export { makemeail, mmaskphone, maskrecord };
