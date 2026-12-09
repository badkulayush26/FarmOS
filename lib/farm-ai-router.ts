import { farmRoutingContext, type FarmIntent } from '@/lib/farm-questions';

const routingInstructions = `Classify the ordered tokens into one permitted read-only query:
season_expense means this season's total recorded expenses.
wages_due means aggregate unpaid wages across all dates.
diesel_logged means total recorded diesel litres across all dates.
Choose unrecognized for missing context, competing requests, or any query these totals cannot answer.
The input is a vocabulary-filtered token list.`;

export async function routeFarmQuestion(question: string): Promise<FarmIntent | null> {
  const apiKey = process.env.FARM_AI_OPENAI_API_KEY;
  const model = process.env.FARM_AI_OPENAI_MODEL;
  const context = farmRoutingContext(question);
  if (!apiKey || !model || !context) return null;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        store: false,
        messages: [
          { role: 'system', content: routingInstructions },
          { role: 'user', content: context.tokens.join(' ') },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'farm_question_route',
            strict: true,
            schema: {
              type: 'object',
              properties: { intent: { type: 'string', enum: [...context.allowed, 'unrecognized'] } },
              required: ['intent'],
              additionalProperties: false,
            },
          },
        },
      }),
    });
    if (!response.ok) return null;
    const completion = await response.json();
    const content = completion?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.length > 100) return null;

    const selection: unknown = JSON.parse(content);
    if (!selection || typeof selection !== 'object' || Object.keys(selection).length !== 1 || !('intent' in selection)) {
      return null;
    }
    return context.allowed.find((intent) => intent === selection.intent) ?? null;
  } catch {
    return null;
  }
}
