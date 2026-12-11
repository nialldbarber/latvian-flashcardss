// Song packs: what the Mac tool bundles (songs.json) and the study units a song line becomes.
// The lyrics and translations in a pack are final: the app never edits them. Plain types only: the contract's own are generated from it.

export type RawWord = { id?: string; surface: string; start: number; end: number; lemma: string; gloss: string; grammar: string; cardId?: string };
export type RawLine = {
  id: string; start: number; end: number; lv: string; en: string; literal: string; note: string; words: RawWord[];
};
export type RawSong = { id: string; title: string; artist: string; album: string; year: number; audio: string; lines: RawLine[] };

// Where the person stopped listening.
export type SongState = { last: { song: string; line: string } };
export const emptySongState = (): SongState => ({ last: { song: '', line: '' } });

export type Word = { id: string; surface: string; start: number; end: number; lemma: string; gloss: string; grammar: string; cardId: string; timed: boolean };
export type Line = {
  id: string; start: number; end: number; lv: string; en: string; literal: string; note: string;
  words: Word[]; learnt: boolean;
};
export type Song = {
  id: string; title: string; artist: string; album: string; year: number; audio: string; lines: Line[];
  learnt: number; total: number; duration: number;
};

export const normalizeWord = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
export const tokens = (text: string) => text.trim().split(/\s+/).filter((t) => normalizeWord(t) !== '');

export function mergeLine(raw: RawLine, learnt: boolean): Line {
  const words: Word[] = raw.words.map((w, i) => ({ id: w.id ?? `word-${i + 1}`, surface: w.surface, start: w.start, end: w.end, lemma: w.lemma, gloss: w.gloss, grammar: w.grammar, cardId: w.cardId ?? '', timed: w.end > w.start }));
  return { id: raw.id, start: raw.start, end: raw.end, lv: raw.lv, en: raw.en, literal: raw.literal, note: raw.note, words, learnt };
}

export function mergeSong(raw: RawSong, learntLines: Set<string>): Song {
  const lines = raw.lines.map((l) => mergeLine(l, learntLines.has(l.id)));
  return {
    id: raw.id, title: raw.title, artist: raw.artist ?? '', album: raw.album ?? '', year: raw.year ?? 0, audio: raw.audio, lines,
    learnt: lines.filter((l) => l.learnt).length, total: lines.length,
    duration: lines.reduce((m, l) => Math.max(m, l.end), 0),
  };
}

// --- Study units made from a line ---

export type LineKind = 'listen' | 'gap' | 'order';
export const LINE_KINDS: LineKind[] = ['listen', 'gap', 'order'];
export const songDeckId = (song: string) => `song-${song}`;

const letters = (s: string) => Array.from(normalizeWord(s)).length;

// The word to blank: the longest of at least four letters, the first when they tie.
export function gapIndex(line: Pick<Line, 'lv'>): number {
  const t = tokens(line.lv);
  let best = -1;
  t.forEach((w, i) => { if (letters(w) >= 4 && (best < 0 || letters(w) > letters(t[best]))) best = i; });
  return best;
}

export function practicable(line: Line, kind: string, song: Pick<Song, 'audio'>): boolean {
  if (song.audio === '' || !(line.end > line.start)) return false;
  const n = tokens(line.lv).length;
  if (kind === 'listen') return n >= 1;
  if (kind === 'gap') return n >= 3 && gapIndex(line) >= 0;
  if (kind === 'order') return n >= 3 && n <= 12;
  return false;
}

// A small deterministic generator: the data module has no randomness, and a card must look
// the same every time it is asked for while it is on screen.
export function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1000003) / 1000003; };
}

export function shuffled<T>(xs: T[], seed: string): T[] {
  const out = xs.slice(), next = seeded(seed);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export type Tile = { id: string; text: string; key: string };

// One tile per word occurrence: a repeated word gets two tiles with their own ids, so each can be placed and returned alone.
export function orderTiles(line: Pick<Line, 'id' | 'lv'>, salt: number): Tile[] {
  const tiles = tokens(line.lv).map((text, i) => ({ id: `t${i + 1}`, text, key: normalizeWord(text) }));
  if (tiles.length < 2) return tiles;
  for (let n = 0; n < 4; n++) {
    const out = shuffled(tiles, `${line.id}:${salt}:${n}`);
    if (out.some((t, i) => t.key !== tiles[i].key)) return out;
  }
  return tiles.slice(1).concat(tiles.slice(0, 1));
}

export const orderAnswer = (line: Pick<Line, 'lv'>) => tokens(line.lv).map(normalizeWord).join(' ');

export function gapOptions(song: Song, line: Line, salt: number): string[] {
  const t = tokens(line.lv), at = gapIndex(line);
  if (at < 0) return [];
  const right = normalizeWord(t[at]);
  const pool: string[] = [];
  const add = (w: string) => { const k = normalizeWord(w); if (k !== right && letters(w) >= 3 && !pool.includes(k)) pool.push(k); };
  t.forEach((w, i) => { if (i !== at) add(w); });
  for (const other of song.lines) if (other.id !== line.id) for (const w of tokens(other.lv)) if (Math.abs(letters(w) - letters(t[at])) <= 2) add(w);
  const picks = shuffled(pool.slice(0, 12), `${line.id}:gap:${salt}`).slice(0, 3);
  return shuffled([right, ...picks], `${line.id}:opts:${salt}`);
}

// The sentence around the blank, as it is spelled in the line.
export function gapParts(line: Pick<Line, 'lv'>) {
  const t = line.lv.trim().split(/\s+/).filter((w) => normalizeWord(w) !== '');
  const at = gapIndex(line);
  if (at < 0) return { before: line.lv, hidden: '', after: '', answer: '' };
  const lead = (w: string) => w.match(/^[^\p{L}\p{N}]*/u)![0];
  const trail = (w: string) => w.match(/[^\p{L}\p{N}]*$/u)![0];
  const word = t[at];
  return {
    before: t.slice(0, at).join(' ') + (at ? ' ' : '') + lead(word),
    hidden: word.slice(lead(word).length, word.length - trail(word).length),
    after: trail(word) + (at < t.length - 1 ? ' ' : '') + t.slice(at + 1).join(' '),
    answer: normalizeWord(word),
  };
}

// The line's play window as m:ss.
export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
