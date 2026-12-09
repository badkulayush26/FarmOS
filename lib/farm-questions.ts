export const farmQuestionExamples = [
  'इस सीज़न का कुल खर्च कितना है?',
  'कुल बकाया मज़दूरी कितनी है?',
  'अब तक कुल कितना डीज़ल दर्ज हुआ है?',
] as const;

type FarmIntent = 'season_expense' | 'wages_due' | 'diesel_logged';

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
