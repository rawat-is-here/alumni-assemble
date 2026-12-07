import env from './env';
import { app_ka_error } from '../utils/errors';

const AIhaikinahi = Boolean(env.aiapikey);

const AIwala = env.aimodel || 'llama-3.3-70b-versatile';

type groqContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

type groqMessage = {
  role: 'system' | 'user';
  content: string | groqContentPart[];
};

const AIclient = AIhaikinahi
  ? {
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: env.aiapikey,
      chatCompletion: async (input: {
        model?: string;
        messages: groqMessage[];
        jsonMode?: boolean;
      }): Promise<string> => {
        const response = await fetch(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${env.aiapikey}`,
            },
            body: JSON.stringify({
              model: input.model || AIwala,
              messages: input.messages,
              temperature: 0.1,
              ...(input.jsonMode
                ? { response_format: { type: 'json_object' } }
                : {}),
            }),
          }
        );

        if (!response.ok) {
          throw new app_ka_error('Groq AI request failed', 502);
        }

        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string | null } }>;
        };

        return data.choices?.[0]?.message?.content || '';
      },
    }
  : null;

export { AIhaikinahi, AIwala };
export default AIclient;
