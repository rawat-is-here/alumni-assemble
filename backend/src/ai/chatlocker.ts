import { requesttype } from '@prisma/client';
import AIclient, { AIhaikinahi, AIwala } from '../config/ai';
import { fromRequestType } from '../utils/topics';

export interface req_input {
  type: requesttype;
  note: string;
  tar_comp?: string;
  tar_role?: string;
  sen_tags?: string[];
}

export interface req_res {
  readyornot: boolean;
  qual_score: number;
  sugg: string[];
  suggtags: string[];
}

const coach_prompt = (input: req_input): string => {
  return JSON.stringify({
    instruction:
      'Evaluate this student mentorship/referral request before sending to an alumnus. Reject vague low-effort messages like "hi sir pls refer". Return ONLY JSON with keys: readyornot (boolean), qual_score (number 0 to 1), sugg (array of max 3 short actionable improvement suggestions), suggtags (array of relevant topic tags).',
    requestType: fromRequestType(input.type),
    targetCompany: input.tar_comp || null,
    targetRole: input.tar_role || null,
    seniorHelpTags: input.sen_tags || [],
    studentNote: input.note,
  });
};

const checks = (input: req_input): req_res => {
  const trimmed = input.note.trim();
  const lower = trimmed.toLowerCase();
  const sugg: string[] = [];

  if (trimmed.length < 30) {
    sugg.push(
      'Add specific background context and your exact ask (at least 30 characters).'
    );
  }

  if (
    (/\b(pls|please)\s+refer\b/i.test(trimmed) ||
      /^(hi|hello)\s*(sir|maam|bhaiya|didi)\b/i.test(trimmed)) &&
    trimmed.length < 60
  ) {
    sugg.push(
      'Avoid generic greetings; explain why you fit and what specific help you need.'
    );
  }

  if (
    input.type === requesttype.open_for_hiring &&
    !input.tar_comp &&
    !input.tar_role
  ) {
    sugg.push('Specify the target company and role or job link.');
  }

  if (
    input.type === requesttype.resume_reviews &&
    !lower.includes('http') &&
    !lower.includes('drive') &&
    !lower.includes('link')
  ) {
    sugg.push('Include a resume link and the target role you are applying for.');
  }

  const suggtags = (input.sen_tags || []).filter((tag) =>
    lower.includes(tag.toLowerCase())
  );

  const qual_score = Math.max(0.1, Number((1 - sugg.length * 0.25).toFixed(2)));

  return {
    readyornot: sugg.length === 0,
    qual_score,
    sugg,
    suggtags: suggtags.length > 0 ? suggtags : [fromRequestType(input.type)],
  };
};

const lock_chats = async (input: req_input): Promise<req_res> => {
  if (!AIhaikinahi || !AIclient) {
    return checks(input);
  }

  try {
    const rawResponse = await AIclient.chatCompletion({
      model: AIwala,
      jsonMode: true,
      messages: [
        {
          role: 'user',
          content: coach_prompt(input),
        },
      ],
    });

    const rawText = rawResponse
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(rawText) as Partial<req_res>;

    const qual_score =
      typeof parsed.qual_score === 'number'
        ? Math.min(1, Math.max(0, parsed.qual_score))
        : 0.5;

    const sugg = Array.isArray(parsed.sugg)
      ? parsed.sugg.filter((item): item is string => typeof item === 'string')
      : [];

    const suggtags = Array.isArray(parsed.suggtags)
      ? parsed.suggtags.filter(
          (item): item is string => typeof item === 'string'
        )
      : [];

    return {
      readyornot:
        typeof parsed.readyornot === 'boolean'
          ? parsed.readyornot
          : sugg.length === 0,
      qual_score,
      sugg,
      suggtags,
    };
  } catch {
    return checks(input);
  }
};

export { coach_prompt, checks, lock_chats };
