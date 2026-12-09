export const farmQuestionExamples = [
  'इस सीज़न का कुल खर्च कितना है?',
  'कुल बकाया मज़दूरी कितनी है?',
  'अब तक कुल कितना डीज़ल दर्ज हुआ है?',
] as const;

export const farmIntents = ['season_expense', 'wages_due', 'diesel_logged'] as const;
export type FarmIntent = (typeof farmIntents)[number];

const questions = new Map<string, FarmIntent>([
  ['इस सीज़न का कुल खर्च कितना है', 'season_expense'],
  ['इस सीजन का कुल खर्च कितना है', 'season_expense'],
  ['season ka total kharcha kitna hai', 'season_expense'],
  ['what did we spend this season', 'season_expense'],
  ['what are my total expenses this season', 'season_expense'],
  ['कुल बकाया मज़दूरी कितनी है', 'wages_due'],
  ['कुल बकाया मजदूरी कितनी है', 'wages_due'],
  ['kitni majdoori baki hai', 'wages_due'],
  ['how much do i owe my workers', 'wages_due'],
  ['what wages are still due', 'wages_due'],
  ['अब तक कुल कितना डीज़ल दर्ज हुआ है', 'diesel_logged'],
  ['अब तक कुल कितना डीजल दर्ज हुआ है', 'diesel_logged'],
  ['ab tak kitna diesel log hua hai', 'diesel_logged'],
  ['how much diesel have we logged', 'diesel_logged'],
  ['what is the total diesel logged', 'diesel_logged'],
]);

export function identifyFarmQuestion(question: string) {
  const normalized = question.normalize().toLowerCase().trim().replace(/[?।.!]+$/, '').trim().replace(/\s+/g, ' ');
  return questions.get(normalized) ?? null;
}

const routingVocabulary = {
  expense: ['expenses', 'expense', 'spending', 'spend', 'spent', 'costs', 'kharcha', 'kharch', 'खर्च', 'व्यय'],
  season: ['season', 'सीजन', 'सीज़न', 'मौसम'],
  wages: ['wages', 'wage', 'worker', 'workers', 'majdoori', 'mazdoori', 'मजदूरी', 'मज़दूरी', 'मजदूर'],
  due: ['due', 'owe', 'outstanding', 'pending', 'baki', 'baaki', 'बकाया', 'बाकी', 'देना'],
  diesel: ['diesel', 'डीजल', 'डीज़ल'],
  recorded: ['logged', 'recorded', 'filled', 'filled-up', 'log', 'दर्ज', 'भरा', 'भराया'],
  total: ['total', 'overall', 'कुल', 'जोड़'],
  current: ['this', 'current', 'now', 'इस', 'अब', 'तक', 'ab'],
  amount: ['how', 'much', 'kitna', 'kitni', 'कितना', 'कितनी', 'लीटर', 'litre', 'litres', 'liter', 'liters'],
  cost: ['cost', 'price', 'rate', 'कीमत', 'दाम', 'रेट'],
  other_period: ['last', 'previous', 'next', 'today', 'month', 'week', 'year', 'पिछला', 'पिछले', 'अगला', 'आज', 'महीना', 'साल'],
  individual: ['one', 'each', 'per', 'specific', 'किसका', 'प्रति'],
  paid: ['paid', 'payment', 'भुगतान', 'दिया'],
  negative: ['not', 'except', 'without', 'नहीं', 'बिना'],
  unsupported: ['apply', 'spray', 'pesticide', 'dose', 'treat', 'sell', 'buy', 'forecast', 'predict', 'recommend', 'compare', 'छिड़काव', 'दवा', 'इलाज', 'खरीद', 'बेच'],
} as const;

type RoutingToken = keyof typeof routingVocabulary;

const normalizedWords = new Map<string, RoutingToken>();

for (const [token, words] of Object.entries(routingVocabulary)) {
  for (const word of words) normalizedWords.set(word.normalize(), token as RoutingToken);
}

/** Only these static tokens can cross the provider boundary. */
export function farmRoutingContext(question: string) {
  const words = question.normalize().toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
  const tokens = words.flatMap((word) => {
    const token = normalizedWords.get(word);
    return token ? [token] : [];
  });
  const features = new Set(tokens);
  if (features.has('unsupported') || features.has('other_period') || features.has('individual') || features.has('negative')) {
    return null;
  }

  const allowed: FarmIntent[] = [];
  if (features.has('expense') && features.has('season')) allowed.push('season_expense');
  if (features.has('wages') && features.has('due') && !features.has('paid')) allowed.push('wages_due');
  if (features.has('diesel') && (features.has('recorded') || features.has('total') || features.has('amount')) && !features.has('cost')) {
    allowed.push('diesel_logged');
  }
  return allowed.length > 0 ? { tokens, allowed } : null;
}
