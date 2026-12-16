import AIclient, { AIhaikinahi } from '../config/ai';
import env from '../config/env';

export interface nikli_info {
  fullName: string | null;
  rollNo: string | null;
  institute: string | null;
  degree: string | null;
  year: number | null;
  confidence: number;
}

export interface docresult {
  status: 'analyzed' | 'ai_unavailable' | 'extraction_failed';
  extractd: nikli_info | null;
  namematch: boolean | null;
  rollmatch: boolean | null;
  insmatch: boolean | null;
  problems: string[];
}

const extractprompt =
  'Extract details from this college transcript, degree certificate, or student ID card. Return only a JSON object with keys: fullName (string or null), rollNo (string or null), institute (string or null), degree (string or null), year (graduation or batch integer year or null), confidence (number from 0 to 1).';

const normaltext = (value?: string | null): string => {
  if (!value) {
    return '';
  }
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const analyzedoc = async (input: {
  buffer: Buffer;
  mimeType: string;
  linkedinName?: string | null;
  recordMatch?: { rollNo: string; name: string; batch: number } | null;
}): Promise<docresult> => {
  if (!AIhaikinahi || !AIclient) {
    return {
      status: 'ai_unavailable',
      extractd: null,
      namematch: null,
      rollmatch: null,
      insmatch: null,
      problems: ['AI service unavailable; manual admin review required'],
    };
  }

  if (!input.mimeType.startsWith('image/')) {
    return {
      status: 'ai_unavailable',
      extractd: null,
      namematch: null,
      rollmatch: null,
      insmatch: null,
      problems: ['PDF uploaded; manual admin review required for PDF files'],
    };
  }

  try {
    const visionModel =
      env.aimodel && env.aimodel.includes('vision')
        ? env.aimodel
        : 'meta-llama/llama-4-scout-17b-16e-instruct';

    const dataUri = `data:${input.mimeType};base64,${input.buffer.toString('base64')}`;

    const rawResponse = await AIclient.chatCompletion({
      model: visionModel,
      jsonMode: true,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: extractprompt },
            { type: 'image_url', image_url: { url: dataUri } },
          ],
        },
      ],
    });

    const rawText = rawResponse
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(rawText) as Partial<nikli_info>;
    const extractd: nikli_info = {
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : null,
      rollNo: typeof parsed.rollNo === 'string' ? parsed.rollNo : null,
      institute: typeof parsed.institute === 'string' ? parsed.institute : null,
      degree: typeof parsed.degree === 'string' ? parsed.degree : null,
      year: typeof parsed.year === 'number' ? parsed.year : null,
      confidence:
        typeof parsed.confidence === 'number'
          ? Math.min(1, Math.max(0, parsed.confidence))
          : 0,
    };

    const problems: string[] = [];

    if (extractd.confidence < 0.6) {
      problems.push('Low extraction confidence from uploaded document');
    }

    let namematch: boolean | null = null;
    if (extractd.fullName && input.linkedinName) {
      const docTokens = normaltext(extractd.fullName).split(' ').filter(Boolean);
      const liTokens = normaltext(input.linkedinName).split(' ').filter(Boolean);
      const shorter = docTokens.length <= liTokens.length ? docTokens : liTokens;
      const longer = docTokens.length <= liTokens.length ? liTokens : docTokens;
      namematch =
        shorter.length > 0 && shorter.every((token) => longer.includes(token));
      if (!namematch) {
        problems.push('Document name does not match LinkedIn profile name');
      }
    } else if (!extractd.fullName) {
      problems.push('Could not extract full name from document');
    }

    let rollmatch: boolean | null = null;
    if (input.recordMatch) {
      if (extractd.rollNo) {
        const cleanDocRoll = normaltext(extractd.rollNo).replace(/\s+/g, '');
        const cleanRecRoll = normaltext(input.recordMatch.rollNo).replace(
          /\s+/g,
          ''
        );
        rollmatch = cleanDocRoll === cleanRecRoll;
        if (!rollmatch) {
          problems.push('Extracted roll number differs from T&P records');
        }
      } else {
        rollmatch = false;
        problems.push('Could not extract roll number to match T&P records');
      }
    }

    let insmatch: boolean | null = null;
    if (extractd.institute) {
      const normIns = normaltext(extractd.institute);
      insmatch =
        normIns.includes('nagpur') &&
        (normIns.includes('iiit') ||
          normIns.includes('indian institute of information technology'));
      if (!insmatch) {
        problems.push('Institute could not be confirmed as IIIT Nagpur');
      }
    } else {
      problems.push('Could not extract institute name from document');
    }

    return {
      status: 'analyzed',
      extractd,
      namematch,
      rollmatch,
      insmatch,
      problems,
    };
  } catch {
    return {
      status: 'extraction_failed',
      extractd: null,
      namematch: null,
      rollmatch: null,
      insmatch: null,
      problems: ['Document extraction failed; manual admin review required'],
    };
  }
};

export { extractprompt, normaltext, analyzedoc };
