import { test, expect } from 'bun:test';
import { select, songUnits, learntLines, endingUnits, tally, type Unit } from '../queue';
import { mergeLine, mergeSong, practicable, orderTiles, orderAnswer, gapIndex, gapParts, gapOptions, normalizeWord, type RawSong } from '../songs';
import { allDrills, allNotes, nounForms, verbForms, splitEnding, explainCloze } from '../endings';
import endings from '../endings.json';
import { schedule, progressKey, type ProgressFile } from '../schedule';

// Synthetic fixtures: nothing here is a real song.
const raw: RawSong = {
  id: 'fx', title: 'Fixture', artist: 'Nobody', album: '', year: 0, audio: 'assets/songs/fx/audio.m4a',
  lines: [
    { id: 'l1', start: 0, end: 3, lv: 'es eju mājās pa tumšo ielu', en: 'I walk home along the dark street', literal: '', note: '',
      words: ['es', 'eju', 'mājās', 'pa', 'tumšo', 'ielu'].map((surface, i) => ({ id: `w${i}`, surface, start: i * 0.5, end: i * 0.5 + 0.5, lemma: surface, gloss: '', grammar: '' })) },
    { id: 'l2', start: 3, end: 6, lv: 'tu esi mana gaišmā,', en: '', literal: '', note: 'not a Latvian word', words: [] },
    { id: 'l3', start: 6, end: 8, lv: 'ej ej ej ej', en: '', literal: '', note: '', words: [] },
  ],
};
const song = (learnt = new Set<string>()) => mergeSong(raw, learnt);

test('every line becomes a study card, and gap and order wait for listen', () => {
  const s = song();
  expect(practicable(s.lines[0], 'listen', s)).toBe(true);
  expect(practicable(s.lines[1], 'listen', s)).toBe(true);
  const progress: ProgressFile = {};
  const kinds = (p: ProgressFile) => select(songUnits([song()], p), p, 0, 10, 99).fresh.map((u) => u.type);
  expect(kinds(progress)).toEqual(['listen', 'listen', 'listen']);
  progress[progressKey('song-fx', 'l1', 'listen')] = schedule(undefined, 'easy', 0, 10);
  expect(kinds(progress)).toContain('gap');
  expect(kinds(progress)).toContain('order');
});

test('a line keeps the lyrics, translation and word timing exactly as bundled', () => {
  const l = mergeLine(raw.lines[0], false);
  expect(l.lv).toBe('es eju mājās pa tumšo ielu');
  expect(l.en).toBe('I walk home along the dark street');
  expect(l.words[2].timed).toBe(true);
});

test('repeated words get distinct tiles that are accepted in either order', () => {
  const tiles = orderTiles(raw.lines[2], 0);
  expect(new Set(tiles.map((t) => t.id)).size).toBe(4);
  expect(orderAnswer(raw.lines[2])).toBe('ej ej ej ej');
  const t2 = orderTiles(raw.lines[0], 1);
  expect(t2.map((t) => t.key).sort()).toEqual(['eju', 'es', 'ielu', 'mājās', 'pa', 'tumšo']);
  expect(t2.map((t) => t.key)).not.toEqual(['es', 'eju', 'mājās', 'pa', 'tumšo', 'ielu']);
  expect(orderTiles(raw.lines[0], 1)).toEqual(t2);
});

test('the gap blanks the longest word and keeps the punctuation outside it', () => {
  const l = { lv: 'Tu esi mana gaisma,' };
  expect(gapIndex(l)).toBe(3);
  expect(gapParts(l)).toEqual({ before: 'Tu esi mana ', hidden: 'gaisma', after: ',', answer: 'gaisma' });
  const s = song();
  const opts = gapOptions(s, s.lines[0], 0);
  expect(opts).toContain(normalizeWord('mājās'));
  expect(opts.length).toBeGreaterThanOrEqual(3);
});

test('the queue deals new cards across kinds and counts what is left per kind', () => {
  const mk = (group: Unit['group'], n: number): Unit[] => Array.from({ length: n }, (_, i) => ({ key: `${group}${i}`, group, type: group, deck: 'd', id: String(i), unlocked: true, payload: null }));
  const units = [...mk('word', 3), ...mk('song', 2), ...mk('ending', 1)];
  const sel = select(units, {}, 0, 10, 4, true);
  expect(sel.fresh.map((u) => u.key)).toEqual(['word0', 'song0', 'ending0', 'word1']);
  expect(select(units, {}, 0, 10, 4, false).fresh.map((u) => u.key)).toEqual(['word0', 'word1', 'word2', 'song0']);
  // The groups take turns for what comes next, while the counts stay the same.
  expect(select(units, {}, 0, 10, 4, true, 1).next?.unit.group).toBe('song');
  expect(select(units, {}, 0, 10, 4, true, 3).next?.unit.group).toBe('ending');
  expect(tally(select(units, {}, 0, 10, 4, true, 2)).words).toBe(2);
  const t = tally(sel);
  expect(t).toMatchObject({ words: 2, songLines: 1, endings: 1, total: 4, minutes: 2 });
});

test('a drill is offered only for a word already learnt, and every form follows its paradigm', () => {
  const known = new Map([['māja', { deck: 'd', card: '1' }]]);
  const sel = select(endingUnits(known, {}), {}, 0, 10, 99);
  expect(sel.fresh.length).toBeGreaterThan(0);
  expect(sel.fresh.every((u) => (u.payload as any).drill.lemma === 'māja')).toBe(true);
  expect(endingUnits(new Map(), {}).filter((u) => u.unlocked)).toEqual([]);
  const rules: Record<number, Record<string, string>> = {
    1: { 'nom-sg': 's', 'nom-pl': 'i', 'gen-sg': 'a', 'gen-pl': 'u', 'dat-sg': 'am', 'dat-pl': 'iem', 'acc-sg': 'u', 'acc-pl': 'us', 'loc-sg': 'ā', 'loc-pl': 'os' },
    2: { 'nom-sg': 'is', 'nom-pl': 'i', 'gen-sg': 'a', 'gen-pl': 'u', 'dat-sg': 'im', 'dat-pl': 'iem', 'acc-sg': 'i', 'acc-pl': 'us', 'loc-sg': 'ī', 'loc-pl': 'os' },
    3: { 'nom-sg': 'us', 'nom-pl': 'i', 'gen-sg': 'us', 'gen-pl': 'u', 'dat-sg': 'um', 'dat-pl': 'iem', 'acc-sg': 'u', 'acc-pl': 'us', 'loc-sg': 'ū', 'loc-pl': 'os' },
    4: { 'nom-sg': 'a', 'nom-pl': 'as', 'gen-sg': 'as', 'gen-pl': 'u', 'dat-sg': 'ai', 'dat-pl': 'ām', 'acc-sg': 'u', 'acc-pl': 'as', 'loc-sg': 'ā', 'loc-pl': 'ās' },
    5: { 'nom-sg': 'e', 'nom-pl': 'es', 'gen-sg': 'es', 'gen-pl': 'u', 'dat-sg': 'ei', 'dat-pl': 'ēm', 'acc-sg': 'i', 'acc-pl': 'es', 'loc-sg': 'ē', 'loc-pl': 'ēs' },
    6: { 'nom-sg': 's', 'nom-pl': 'is', 'gen-sg': 's', 'gen-pl': 'u', 'dat-sg': 'ij', 'dat-pl': 'īm', 'acc-sg': 'i', 'acc-pl': 'is', 'loc-sg': 'ī', 'loc-pl': 'īs' },
  };
  for (const n of endings.nouns) for (const [form, v] of Object.entries(nounForms(n as any))) expect(v.endsWith(rules[n.decl][form])).toBe(true);
  for (const v of endings.verbs) {
    const f = verbForms(v as any), stem = f['pres-1sg'];
    const ends: Record<number, string[]> = { 1: ['u', '', '', 'am', 'at'], 2: ['ju', '', '', 'jam', 'jat'], 3: ['u', 'i', 'a', 'ām', 'āt'] };
    expect(Object.values(f).length).toBe(5);
    if (v.conj === 3) expect(f['pres-3'].endsWith('a')).toBe(true);
    expect(f['pres-1pl'].endsWith(ends[v.conj][3])).toBe(true);
    expect(f['pres-2pl'].endsWith(ends[v.conj][4])).toBe(true);
    expect(stem.endsWith(ends[v.conj][0])).toBe(true);
  }
  expect(allDrills().every((d) => d.answer !== '' && d.label !== '')).toBe(true);
});

test('grammar notes build their tables from the same forms', () => {
  const loc = allNotes().find((n) => n.id === 'locative')!;
  expect(loc.rows.map((r) => r.cells[1].stem)).toEqual(['galds', 'skapis', 'tirgus', 'māja', 'upe', 'pils']);
  expect(loc.rows[3].cells[2]).toMatchObject({ stem: 'māj', end: 'ā' });
  expect(loc.rows[3].cells[3]).toMatchObject({ stem: 'māj', end: 'ās' });
  expect(splitEnding('galds', 'galdos')).toEqual({ stem: 'gald', end: 'os' });
  expect(loc.examples[0]).toEqual({ before: 'Es dzīvoju ', hit: 'Rīgā', after: '.', en: 'I live in Riga.' });
  expect(explainCloze('varēt', 'varētu').note).toBe('conditional');
  expect(explainCloze('varēt', 'varēs').note).toBe('');
});
