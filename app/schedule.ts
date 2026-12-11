// Anki's scheduler: pure functions, no storage.
// --- Scheduling: Anki's SM-2 scheduler with its default deck options. ---
// Learning steps 1 min and 10 min, graduating interval 1 day, easy interval 4 days,
// starting ease 2.5; a lapse relearns on one 10 min step and restarts at 1 day.
// Anki also varies each review interval by a small random amount; the data module has
// no randomness, so intervals here are exact.

export type Grade = 'again' | 'hard' | 'good' | 'easy';

// One card's schedule. `due` is a time in ms while (re)learning and a day number in review.
export type Progress = {
  state: 'learning' | 'review' | 'relearning';
  step: number;
  due: number;
  ivl: number; // days
  ease: number;
  lapses: number;
  first: number; // the day it was first studied: counts against that day's new cards
};

export type ProgressFile = Record<string, Progress>;
export const progressKey = (deck: string, card: string, kind: string = 'word') =>
  kind === 'word' ? `${deck}:${card}` : `${deck}:${card}:${kind}`;

export const MINUTE = 60000;
const STEPS = [1, 10];
const RELEARN_STEPS = [10];
const MAX_IVL = 36500;
const MIN_EASE = 1.3;
// A day starts at 4 am, as Anki's does, so a session past midnight is still today's.
export const DAY_START = 4 * 3600000;

export const dayNumber = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};

const fresh = (day: number): Progress => ({ state: 'learning', step: 0, due: 0, ivl: 0, ease: 2.5, lapses: 0, first: day });

// The card's schedule after a grade given at time `at` on day `day`; `p` undefined is a new card.
export function schedule(p: Progress | undefined, g: Grade, at: number, day: number): Progress {
  const c = p ?? fresh(day);
  if (c.state === 'review') {
    const late = Math.max(0, day - c.due);
    const hard = Math.min(MAX_IVL, Math.max(c.ivl + 1, Math.floor(c.ivl * 1.2)));
    const good = Math.min(MAX_IVL, Math.max(hard + 1, Math.floor((c.ivl + late / 2) * c.ease)));
    const easy = Math.min(MAX_IVL, Math.max(good + 1, Math.floor((c.ivl + late) * c.ease * 1.3)));
    if (g === 'again') {
      return { ...c, state: 'relearning', step: 0, due: at + RELEARN_STEPS[0] * MINUTE, ivl: 1, ease: Math.max(MIN_EASE, c.ease - 0.2), lapses: c.lapses + 1 };
    }
    if (g === 'hard') return { ...c, ivl: hard, due: day + hard, ease: Math.max(MIN_EASE, c.ease - 0.15) };
    if (g === 'good') return { ...c, ivl: good, due: day + good };
    return { ...c, ivl: easy, due: day + easy, ease: c.ease + 0.15 };
  }
  const relearning = c.state === 'relearning';
  const steps = relearning ? RELEARN_STEPS : STEPS;
  const graduate = (ivl: number): Progress => ({ ...c, state: 'review', step: 0, ivl, due: day + ivl });
  if (g === 'again') return { ...c, step: 0, due: at + steps[0] * MINUTE };
  if (g === 'hard') {
    // On the first of several steps Hard waits halfway to the next; on a lone step, half as long again.
    const minutes = c.step === 0 && steps.length > 1 ? (steps[0] + steps[1]) / 2 : steps.length === 1 ? steps[0] * 1.5 : steps[c.step];
    return { ...c, due: at + minutes * MINUTE };
  }
  if (g === 'good') {
    if (c.step + 1 < steps.length) return { ...c, step: c.step + 1, due: at + steps[c.step + 1] * MINUTE };
    return graduate(relearning ? c.ivl : 1);
  }
  return graduate(relearning ? c.ivl + 1 : 4);
}

// What a grade's button says: how long until the card is seen again.
export function intervalLabel(p: Progress | undefined, g: Grade, at: number, day: number): string {
  const n = schedule(p, g, at, day);
  if (n.state !== 'review') return `< ${Math.ceil((n.due - at) / MINUTE)} min`;
  if (n.ivl < 30) return `${n.ivl} d`;
  if (n.ivl < 365) return `${(n.ivl / 30).toFixed(1)} mo`;
  return `${(n.ivl / 365).toFixed(1)} y`;
}

