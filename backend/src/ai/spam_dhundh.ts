import crypto from 'crypto';
import AIclient, { AIhaikinahi, AIwala } from '../config/ai';
import { incrAtomicWithTtl } from '../utils/password';

export interface spam_result {
  flag: boolean;
  spamscore: number;
  reason: string[];
  checkflood: boolean;
}

const spam_prompt = (text: string): string => {
  return JSON.stringify({
    instruction:
      'Analyze this campus alumni portal message for spam, phishing, harassment, or abusive content. Return ONLY JSON with keys: flag (boolean), spamscore (number 0 to 1), reason (array of short strings explaining flags, empty if clean).',
    messageText: text,
  });
};

const checkflood = async (
  senderId: string,
  text: string
): Promise<boolean> => {
  const normalized = text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (normalized.length < 10) {
    return false;
  }

  const digest = crypto.createHash('sha256').update(normalized).digest('hex');
  const key = `flood:${senderId}:${digest}`;
  const count = await incrAtomicWithTtl(key, 3600);

  return count >= 3;
};

const spamcheck = (text: string, isFlood: boolean): spam_result => {
  const reason: string[] = [];
  const urlMatches = text.match(/https?:\/\//gi) || [];

  if (isFlood) {
    reason.push('Repeated copy-paste message detected across multiple requests');
  }

  if (urlMatches.length > 3) {
    reason.push('Excessive external links detected');
  }

  if (/(telegram|whatsapp\s*group|earn\s*money|crypto|click\s*here)/i.test(text)) {
    reason.push('Suspicious promotional or phishing keywords detected');
  }

  if (/(.)\1{9,}/.test(text)) {
    reason.push('Excessive repeated characters detected');
  }

  const spamscore = Math.min(
    1,
    Number((reason.length * 0.35 + (isFlood ? 0.3 : 0)).toFixed(2))
  );

  return {
    flag: isFlood || spamscore >= 0.6,
    spamscore,
    reason,
    checkflood: isFlood,
  };
};

// Local spam rules only (never calls external AI) — used for chat messages
const localSpamCheck = async (
  senderId: string,
  text: string
): Promise<spam_result> => {
  let isFlood = false;
  try {
    isFlood = await checkflood(senderId, text);
  } catch {
    isFlood = false;
  }

  return spamcheck(text, isFlood);
};

const deletespam = async (
  senderId: string,
  text: string
): Promise<spam_result> => {
  const heuristic = await localSpamCheck(senderId, text);

  if (!AIhaikinahi || !AIclient) {
    return heuristic;
  }

  try {
    const rawResponse = await AIclient.chatCompletion({
      model: AIwala,
      jsonMode: true,
      messages: [
        {
          role: 'user',
          content: spam_prompt(text),
        },
      ],
    });

    const rawText = rawResponse
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(rawText) as {
      flag?: boolean;
      spamscore?: number;
      reason?: unknown;
    };

    const aiReasons = Array.isArray(parsed.reason)
      ? parsed.reason.filter((item): item is string => typeof item === 'string')
      : [];

    const aiScore =
      typeof parsed.spamscore === 'number'
        ? Math.min(1, Math.max(0, parsed.spamscore))
        : 0;

    const combinedReasons = Array.from(
      new Set([...heuristic.reason, ...aiReasons])
    );
    const combinedScore = Math.max(heuristic.spamscore, aiScore);

    return {
      flag: Boolean(parsed.flag) || heuristic.flag || combinedScore >= 0.7,
      spamscore: Number(combinedScore.toFixed(2)),
      reason: combinedReasons,
      checkflood: heuristic.checkflood,
    };
  } catch {
    return heuristic;
  }
};

export { spam_prompt, checkflood, spamcheck, localSpamCheck, deletespam };
