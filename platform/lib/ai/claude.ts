/**
 * The one place that talks to the AI model (Claude, through Anthropic's Messages API).
 * Everything else asks for "a JSON answer to this prompt" and does not care which model runs it.
 */

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const aiModel = () => process.env.AI_MODEL || 'claude-haiku-5-5';

/** US dollars per million tokens, for cost estimates. Defaults are Claude Haiku 5.5's base prices. */
export const aiPrices = () => ({
  input: Number(process.env.AI_PRICE_INPUT_PER_MTOK || 0.1),
  output: Number(process.env.AI_PRICE_OUTPUT_PER_MTOK || 0.5),
});

export class AiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = 'AiError';
  }
}

export interface AiUsage {
  input_tokens: number;
  output_tokens: number;
}

/** Sends one prompt and returns the model's answer parsed as JSON that follows `schema`. */
export async function askForJson<T>(o: { system: string; user: string; schema: object; maxTokens?: number }): Promise<{ data: T; usage: AiUsage }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new AiError('AI is not switched on for this deployment.');

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': process.env.ANTHROPIC_VERSION || '2026-10-21',
    },
    body: JSON.stringify({
      model: aiModel(),
      max_tokens: o.maxTokens ?? 4000,
      system: o.system,
      messages: [{ role: 'user', content: o.user }],
      output_config: { format: { type: 'json_schema', schema: o.schema } },
    }),
    cache: 'no-store',
  });

  const json = (await response.json().catch(() => ({}))) as {
    content?: { type: string; text?: string }[];
    stop_reason?: string;
    usage?: AiUsage;
    error?: { message?: string };
  };
  if (!response.ok) throw new AiError(json.error?.message ?? `The AI service answered ${response.status}`, response.status);
  if (json.stop_reason === 'max_tokens') throw new AiError('The AI answer was cut off before it finished.');
  if (json.stop_reason === 'refusal') throw new AiError('The AI declined to answer.');

  const text = json.content?.find((block) => block.type === 'text')?.text;
  if (!text) throw new AiError('The AI returned no answer.');
  try {
    return { data: JSON.parse(text) as T, usage: json.usage ?? { input_tokens: 0, output_tokens: 0 } };
  } catch {
    throw new AiError('The AI answer could not be read.');
  }
}
