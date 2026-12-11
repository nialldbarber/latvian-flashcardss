import type { Answer, Result, Sources, Storage } from './app.contract.d.ts';
// Built from ../decks/*.csv by tools/starter-decks.mjs. CC BY-SA 4.0 data: see ../decks/README.md.
import starterDecks from './starter-decks.json';
import songBundle from './songs.json';
import { select, tally, songUnits, learntLines, endingUnits, type Unit, type Picked, type LineUnit, type EndingUnit } from './queue';
import { mergeSong, emptySongState, gapParts, gapOptions, orderTiles, orderAnswer, type RawSong, type Song, type SongState } from './songs';
import { allNotes, explainCloze } from './endings';
import { schedule, intervalLabel, progressKey, dayNumber, type Grade, type Progress, type ProgressFile } from './schedule';

// Decks live in one JSON file; a picked CSV is read from the picker's copy.
export const grants =
  'fs.read app:/data/decks.json\nfs.write app:/data/decks.json\nfs.read app:/data/progress.json\nfs.write app:/data/progress.json\nfs.read app:/data/songstate.json\nfs.write app:/data/songstate.json\nfs.read app:/data/activity.json\nfs.write app:/data/activity.json\nfs.read app:/tmp/picked';

type Deck = Result<'loadDecks'>[number];
type Card = Deck['cards'][number];
type Reply = { ok: boolean; error: string };

const FILE = 'app:/data/decks.json';

const load = (storage: Storage): Promise<Deck[]> =>
  storage.fs.readFile(FILE).then(
    // Decks saved before cards carried examples lack those fields: fill them in.
    // Only the starter decks are recorded (tools/audio.mjs), so an imported card has no audio.
    (bytes) =>
      (JSON.parse(new TextDecoder().decode(bytes)) as Deck[]).map((d) => ({
        ...d,
        cards: d.cards.map((c) => ({
          ...c,
          exampleLv: c.exampleLv ?? '',
          exampleEn: c.exampleEn ?? '',
          note: c.note ?? '',
          exampleForm: c.exampleForm ?? '',
          exampleStart: c.exampleStart ?? -1,
          wordAudio: '',
          sentenceAudio: '',
        })),
      })),
    (e) => {
      if (e.code === 'ENOENT') return []; // no file yet (and at build, code 'bake')
      throw e;
    },
  );

const save = (storage: Storage, decks: Deck[]) =>
  storage.fs.atomicWriteFile(FILE, new TextEncoder().encode(JSON.stringify(decks)));

const wordChar = (c: string | undefined) => c !== undefined && (c.toLowerCase() !== c.toUpperCase() || (c >= '0' && c <= '9'));

// Where the card's word stands in its example: the first case-sensitive occurrence of
// `form` that is a whole word, or -1 when there is none (the sentence is then shown plain).
export function findForm(sentence: string, form: string): number {
  if (form === '') return -1;
  for (let at = sentence.indexOf(form); at !== -1; at = sentence.indexOf(form, at + 1)) {
    if (!wordChar(sentence[at - 1]) && !wordChar(sentence[at + form.length])) return at;
  }
  return -1;
}

// CSV with columns front, back and optionally example_lv, example_en, note, example_form
// (the word as the example spells it, often inflected); a row may
// stop after back or leave the later ones empty. Quoted fields may hold commas, quotes
// ("") and newlines. A first row starting "front,back" is a header and is skipped.
export function parseCsv(text: string): Omit<Card, 'id'>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const cards = rows
    .map((r) => ({
      front: (r[0] ?? '').trim(),
      back: (r[1] ?? '').trim(),
      exampleLv: (r[2] ?? '').trim(),
      exampleEn: (r[3] ?? '').trim(),
      note: (r[4] ?? '').trim(),
      exampleForm: (r[5] ?? '').trim(),
      exampleStart: findForm((r[2] ?? '').trim(), (r[5] ?? '').trim()),
      wordAudio: '',
      sentenceAudio: '',
    }))
    .filter((r) => r.front !== '' && r.back !== '');
  const head = cards[0];
  if (head && head.front.toLowerCase() === 'front' && head.back.toLowerCase() === 'back') cards.shift();
  return cards;
}

export type StudyKind = 'word' | 'cloze' | 'listening';
export { schedule, intervalLabel, progressKey, dayNumber, DAY_START, MINUTE } from './schedule';
export type { Grade, Progress, ProgressFile } from './schedule';

export function canPractice(card: Card, kind: string): boolean {
  if (kind === 'word') return true;
  if (kind === 'listening') return card.exampleLv.trim() !== '' && card.sentenceAudio !== '';
  return kind === 'cloze' && card.exampleForm !== '' && card.exampleStart >= 0 &&
    findForm(card.exampleLv, card.exampleForm) === card.exampleStart;
}

// Diacritics remain significant; canonically equivalent Unicode and case do not.
export const normalizeAnswer = (value: string) => value.normalize('NFC').trim().toLowerCase();
export function compareAnswer(typed: string, expected: string) {
  const a = Array.from(normalizeAnswer(typed)), b = Array.from(normalizeAnswer(expected));
  // Edit-distance alignment prevents a missing letter from marking the entire suffix wrong.
  const dp = Array.from({length: a.length + 1}, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = Math.min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  const letters: {id: string; typed: string; expected: string; correct: boolean}[] = [];
  let i = a.length, j = b.length;
  while (i || j) {
    if (i && j && dp[i][j] === dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1)) {
      letters.unshift({id: `${i}-${j}`, typed: a[i-1], expected: b[j-1], correct: a[i-1] === b[j-1]}); i--; j--;
    } else if (i && dp[i][j] === dp[i-1][j] + 1) {
      letters.unshift({id: `${i}-${j}`, typed: a[i-1], expected: '·', correct: false}); i--;
    } else {
      letters.unshift({id: `${i}-${j}`, typed: '·', expected: b[j-1], correct: false}); j--;
    }
  }
  return {correct: normalizeAnswer(typed) === normalizeAnswer(expected), letters};
}

const PROGRESS = 'app:/data/progress.json';
const SONGSTATE = 'app:/data/songstate.json';
const ACTIVITY = 'app:/data/activity.json';

const readJson = async <T>(storage: Storage, file: string, empty: T): Promise<T> =>
  storage.fs.readFile(file).then(
    (bytes) => JSON.parse(new TextDecoder().decode(bytes)) as T,
    (e) => {
      if (e.code === 'ENOENT') return empty;
      throw e;
    },
  );
const writeJson = (storage: Storage, file: string, value: unknown) =>
  storage.fs.atomicWriteFile(file, new TextEncoder().encode(JSON.stringify(value)));

const loadProgress = (storage: Storage) => readJson<ProgressFile>(storage, PROGRESS, {});
const saveProgress = (storage: Storage, progress: ProgressFile) => writeJson(storage, PROGRESS, progress);
const loadSongState = async (storage: Storage): Promise<SongState> => ({ ...emptySongState(), ...(await readJson<Partial<SongState>>(storage, SONGSTATE, {})) });

const allDecks = async (storage: Storage): Promise<Deck[]> => [...(starterDecks as Deck[]), ...(await load(storage))];

// New cards still allowed today: the limit is shared by every deck, song line and drill.
const newAllowance = (progress: ProgressFile, day: number, limit: number) =>
  Math.max(0, limit - Object.values(progress).filter((p) => p.first === day).length);

// --- Activity: cards graded and an estimate of time spent, per day, for the streak and the week ---

type Activity = Record<string, { cards: number; ms: number; last: number }>;
const IDLE = 90000;
async function recordActivity(storage: Storage, dayKey: string, at: number) {
  const all = await readJson<Activity>(storage, ACTIVITY, {});
  const d = all[dayKey] ?? { cards: 0, ms: 0, last: 0 };
  // The time between two grades counts unless it is a long pause; the first grade of a stretch counts a fixed 20 s.
  const gap = d.last > 0 && at > d.last ? at - d.last : IDLE + 1;
  all[dayKey] = { cards: d.cards + 1, ms: d.ms + (gap <= IDLE ? gap : 20000), last: at };
  await writeJson(storage, ACTIVITY, all);
}
const dayName = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10);

// --- Units: everything that can be asked, from decks, songs and the endings tables ---

type CardUnit = { card: Card };
export function deckUnits(deck: Deck, kind: string): Unit<CardUnit>[] {
  const out: Unit<CardUnit>[] = [];
  for (const card of deck.cards) {
    if (!canPractice(card, kind)) continue;
    // Once unlocked, a sentence keeps its own schedule even if the word later lapses.
    out.push({ key: progressKey(deck.id, card.id, kind), group: kind === 'word' ? 'word' : 'sentence', type: kind, deck: deck.id, id: card.id, unlocked: true, payload: { card } });
  }
  return out;
}
const withUnlock = (units: Unit<CardUnit>[], progress: ProgressFile): Unit<CardUnit>[] =>
  units.map((u) => (u.type === 'word' ? u : { ...u, unlocked: progress[progressKey(u.deck, u.id)]?.state === 'review' }));

export function today(deck: Deck, progress: ProgressFile, at: number, day: number, allowance: number, kind: string = 'word') {
  const sel = select(withUnlock(deckUnits(deck, kind), progress), progress, at, day, allowance);
  return { next: sel.next ? { card: (sel.next.unit.payload as CardUnit).card, p: sel.next.p } : undefined, newCount: sel.newCount, learnCount: sel.learnCount, dueCount: sel.dueCount };
}

type Everything = { decks: Deck[]; songs: Song[]; state: SongState; progress: ProgressFile; units: Unit<any>[]; known: Map<string, { deck: string; card: string }> };
const mergedSongs = (progress: ProgressFile) =>
  (songBundle as RawSong[]).map((s) => mergeSong(s, learntLines(s.id, s.lines.map((l) => l.id), progress)));

async function everything(storage: Storage): Promise<Everything> {
  const [decks, progress, state] = await Promise.all([allDecks(storage), loadProgress(storage), loadSongState(storage)]);
  const songs = mergedSongs(progress);
  const known = new Map<string, { deck: string; card: string }>();
  const units: Unit<any>[] = [];
  for (const d of decks) {
    for (const kind of ['word', 'cloze', 'listening']) units.push(...withUnlock(deckUnits(d, kind), progress));
    for (const c of d.cards) if (progress[progressKey(d.id, c.id)]?.state === 'review' && !known.has(c.front)) known.set(c.front, { deck: d.id, card: c.id });
  }
  units.push(...songUnits(songs, progress), ...endingUnits(known, progress));
  return { decks, songs, state, progress, units, known };
}

const blankCard = (): Card => ({ id: '', front: '', back: '', exampleLv: '', exampleEn: '', note: '', exampleForm: '', exampleStart: -1, wordAudio: '', sentenceAudio: '' });
const noteTitle = (id: string) => allNotes().find((n) => n.id === id)?.title ?? '';

type TaskShape = Result<'studyNext'>['tasks'][number];
function toTask(picked: Picked<any>, every: Everything): TaskShape {
  const { unit, p } = picked;
  const base: TaskShape = {
    key: unit.key, type: unit.type, deck: unit.deck, heading: '', title: '', tag: p === undefined ? 'New' : p.state === 'review' ? 'Review' : 'Learning',
    card: blankCard(), audio: '', start: 0, end: 0, lv: '', en: '', literal: '', note: '', lineNo: 0, before: '', hidden: '', after: '', options: [], tiles: [],
    expect: '', prompt: '', declension: '', grammar: '', grammarTitle: '',
  };
  if (unit.group === 'word' || unit.group === 'sentence') {
    const deck = every.decks.find((d) => d.id === unit.deck);
    const label = unit.type === 'word' ? 'Word' : unit.type === 'cloze' ? 'Sentence · fill the gap' : 'Sentence · listen';
    return { ...base, heading: label, title: deck?.title ?? '', card: (unit.payload as CardUnit).card };
  }
  if (unit.group === 'song') {
    const { song, lineId, kind } = unit.payload as LineUnit;
    const line = song.lines.find((l) => l.id === lineId)!;
    const salt = (p?.lapses ?? 0) * 3 + (p ? p.step + 1 : 0);
    const gap = gapParts(line);
    const common = { ...base, heading: `Song line · ${kind}`, title: song.title, audio: song.audio, start: line.start, end: line.end, lv: line.lv, en: line.en, literal: line.literal, note: line.note, lineNo: song.lines.indexOf(line) + 1 };
    if (kind === 'gap') return { ...common, before: gap.before, hidden: gap.hidden, after: gap.after, expect: gap.answer, options: gapOptions(song, line, salt) };
    if (kind === 'order') return { ...common, tiles: orderTiles(line, salt), expect: orderAnswer(line) };
    return common;
  }
  const { drill, cardId, deckId } = unit.payload as EndingUnit;
  const known = every.decks.find((d) => d.id === deckId)?.cards.find((c) => c.id === cardId);
  const [lv, en] = drill.example ?? ['', ''];
  return {
    ...base, heading: `Endings · ${drill.declension.includes('conj') ? 'verbs' : 'nouns'}`, title: drill.lemma, lv, en, expect: drill.answer, prompt: drill.label,
    declension: `${known?.back ? known.back + ' · ' : ''}${drill.declension}`, grammar: drill.noteId, grammarTitle: noteTitle(drill.noteId),
    card: { ...blankCard(), front: drill.lemma, back: known?.back ?? '' },
  };
}

const gradeOf = (g: string): Grade | undefined => (g === 'again' || g === 'hard' || g === 'good' || g === 'easy' ? g : undefined);

// --- Songs: the bundle (songs.json, made by tools/songs.mjs), final as bundled ---

const sources: Sources = {
  checkAnswer: ([typed, expected, lemma]) => ({ ...compareAnswer(typed, expected), ...(({ note, text }) => ({ note, explain: text }))(explainCloze(lemma, expected)) }),
  loadCounts: async ([dayKey, limit], _store, storage) => {
    const progress = await loadProgress(storage);
    const day = dayNumber(dayKey);
    const allowance = newAllowance(progress, day, limit);
    return (await allDecks(storage)).map((d) => {
      const t = today(d, progress, 0, day, allowance);
      return { id: d.id, newCount: t.newCount, learnCount: t.learnCount, dueCount: t.dueCount };
    });
  },

  // The queue: across decks, sentences, song lines and endings, or one deck (or song) and kind when `scope`
  // and `kind` say so. `key` is the card just answered, "" for none.
  studyNext: async ([key, grade, at, dayKey, limit, scope, kind], _store, storage): Promise<Result<'studyNext'>> => {
    const every = await everything(storage);
    const day = dayNumber(dayKey);
    const g = gradeOf(grade);
    const asked = every.units.find((u) => u.key === key);
    if (asked && g && (every.progress[key] || asked.unlocked)) {
      every.progress[key] = schedule(every.progress[key], g, at, day);
      await saveProgress(storage, every.progress);
      await recordActivity(storage, dayKey, at);
      // A graded line may have unlocked others and changed which lines are learnt.
      return sources.studyNext([ '', '', at, dayKey, limit, scope, kind ], _store, storage, undefined as never) as Promise<Result<'studyNext'>>;
    }
    const allowance = newAllowance(every.progress, day, limit);
    const units = every.units.filter((u) => (scope === '' || u.deck === scope) && (kind === '' || u.type === kind));
    const activity = (await readJson<Activity>(storage, ACTIVITY, {}))[dayKey];
    const sel = select(units, every.progress, at, day, allowance, scope === '', activity?.cards ?? 0);
    const label = (x: Grade) => (sel.next ? intervalLabel(sel.next.p, x, at, day) : '');
    return {
      scope, kind, tasks: sel.next ? [toTask(sel.next, every)] : [],
      again: label('again'), hard: label('hard'), good: label('good'), easy: label('easy'),
      tally: tally(sel), done: activity?.cards ?? 0, due: sel.dueCount, learning: sel.learnCount, fresh: sel.newCount,
    };
  },

  loadOverview: async ([dayKey, limit], _store, storage): Promise<Result<'loadOverview'>> => {
    const every = await everything(storage);
    const day = dayNumber(dayKey);
    const sel = select(every.units, every.progress, 0, day, newAllowance(every.progress, day, limit), true);
    const tomorrow = select(every.units, every.progress, 0, day + 1, 0, true).dueCount;
    const activity = await readJson<Activity>(storage, ACTIVITY, {});
    const cardsOn = (n: number) => activity[dayName(n)]?.cards ?? 0;
    let streak = 0;
    for (let n = cardsOn(day) > 0 ? day : day - 1; cardsOn(n) > 0; n--) streak++;
    const week = Array.from({ length: 7 }, (_, i) => {
      const n = day - 6 + i;
      return { key: dayName(n), label: 'SMTWTFS'[(n + 4) % 7], minutes: Math.round((activity[dayName(n)]?.ms ?? 0) / 60000), today: n === day };
    });
    const last = every.songs.find((s) => s.id === every.state.last.song) ?? every.songs[0];
    const lastIndex = last ? Math.max(0, last.lines.findIndex((l) => l.id === every.state.last.line)) : 0;
    return {
      dateText: new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(day * 86400000)),
      tally: tally(sel), done: activity[dayKey]?.cards ?? 0, doneMinutes: Math.round((activity[dayKey]?.ms ?? 0) / 60000), streak, week,
      weekMinutes: week.reduce((n, d) => n + d.minutes, 0), weekTop: week.reduce((m, d) => Math.max(m, d.minutes), 0), tomorrow,
      song: last ? { id: last.id, title: last.title, artist: last.artist, line: lastIndex + 1, lines: last.total, learnt: last.learnt, started: every.state.last.song === last.id } : { id: '', title: '', artist: '', line: 0, lines: 0, learnt: 0, started: false },
    };
  },

  loadSongs: async (_args, _store, storage): Promise<Result<'loadSongs'>> => mergedSongs(await loadProgress(storage)) as Result<'loadSongs'>,

  markLast: async ([songId, lineId], _store, storage): Promise<Reply> => {
    const state = await loadSongState(storage);
    if (state.last.song !== songId || state.last.line !== lineId) {
      state.last = { song: songId, line: lineId };
      await writeJson(storage, SONGSTATE, state);
    }
    return { ok: true, error: '' };
  },

  // Makes a card in the deck "Song words" from a word of a song line.
  addWord: async ([songId, lineId, wordId], _store, storage): Promise<Reply> => {
    const every = await everything(storage);
    const line = every.songs.find((s) => s.id === songId)?.lines.find((l) => l.id === lineId);
    const word = line?.words.find((w) => w.id === wordId);
    if (!line || !word) return { ok: false, error: 'That word is not in the song.' };
    const front = (word.lemma || word.surface).trim();
    if (every.decks.some((d) => d.cards.some((c) => c.front.toLowerCase() === front.toLowerCase()))) return { ok: false, error: `${front} is already in your decks.` };
    const decks = await load(storage);
    let deck = decks.find((d) => d.id === 'songwords');
    if (!deck) { deck = { id: 'songwords', title: 'Song words', cards: [] }; decks.push(deck); }
    deck.cards.push({
      id: String(deck.cards.reduce((n, c) => Math.max(n, Number(c.id) || 0), 0) + 1), front, back: word.gloss || '(not glossed yet)',
      exampleLv: line.lv, exampleEn: line.en, note: word.grammar, exampleForm: word.surface, exampleStart: findForm(line.lv, word.surface),
      wordAudio: '', sentenceAudio: '',
    });
    await save(storage, decks);
    return { ok: true, error: '' };
  },

  // What the decks already say about a lemma: its meaning and an example, for the word sheet.
  wordInfo: async ([lemma], _store, storage): Promise<Result<'wordInfo'>> => {
    const key = lemma.trim().toLowerCase();
    for (const d of await allDecks(storage)) {
      const c = d.cards.find((x) => x.front.toLowerCase() === key);
      if (c) return { found: true, deck: d.title, back: c.back, exampleLv: c.exampleLv, exampleEn: c.exampleEn, exampleStart: c.exampleStart, exampleForm: c.exampleForm, wordAudio: c.wordAudio, sentenceAudio: c.sentenceAudio };
    }
    return { found: false, deck: '', back: '', exampleLv: '', exampleEn: '', exampleStart: -1, exampleForm: '', wordAudio: '', sentenceAudio: '' };
  },

  loadGrammar: () => allNotes(),

  loadDecks: (_args, _store, storage) => load(storage),

  loadStarterDecks: () => starterDecks,

  importDeck: async ([title, path], _store, storage): Promise<Reply> => {
    let text: string;
    try {
      text = new TextDecoder().decode(await storage.fs.readFile(path));
    } catch {
      return { ok: false, error: 'That file could not be read.' };
    }
    const cards = parseCsv(text).map((c, i) => ({ id: String(i + 1), ...c }));
    if (cards.length === 0) {
      return { ok: false, error: 'No cards found. Each row needs a front and a back, separated by a comma.' };
    }
    const decks = await load(storage);
    const id = String(decks.reduce((n, d) => Math.max(n, Number(d.id) || 0), 0) + 1);
    await save(storage, [...decks, { id, title, cards }]);
    return { ok: true, error: '' };
  },

  removeDeck: async ([id], _store, storage): Promise<Reply> => {
    await save(storage, (await load(storage)).filter((d) => d.id !== id));
    // A later import reuses the id, so the deck's schedule goes with it.
    const progress = await loadProgress(storage);
    await saveProgress(storage, Object.fromEntries(Object.entries(progress).filter(([k]) => !k.startsWith(`${id}:`))));
    return { ok: true, error: '' };
  },
};

export const answer: Answer = (source, args, store, storage, native) =>
  sources[source](args, store, storage, native);
