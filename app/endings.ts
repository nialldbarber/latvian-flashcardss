// Endings drills and grammar notes, from endings.json: forms written out by hand from the standard
// paradigms (see "source" there). A drill is only offered for a lemma the learner already knows.
import data from './endings.json';

export type Drill = {
  lemma: string; form: string; key: string; answer: string; label: string; declension: string; noteId: string;
  example: [string, string] | undefined;
};

type Noun = { lemma: string; gender: string; decl: number; f: string; tableOnly?: boolean };
type Verb = { lemma: string; conj: number; f: string };

const ordinal = (n: number) => ['', '1st', '2nd', '3rd', '4th', '5th', '6th'][n] ?? `${n}th`;
const NOUNS = data.nouns as Noun[];
const VERBS = data.verbs as Verb[];
const labels = data.labels as Record<string, string>;
export const caseOf = (form: string) => form.split('-')[0];
export const noteFor = (form: string) => ({ loc: 'locative', acc: 'accusative', gen: 'genitive', dat: 'dative', pres: 'present' } as Record<string, string>)[caseOf(form)] ?? '';

export function nounForms(n: Noun): Record<string, string> {
  const out: Record<string, string> = {};
  const parts = n.f.split(' ');
  data.nounOrder.forEach((k, i) => { if (parts[i] && parts[i] !== '-') out[k] = parts[i]; });
  return out;
}
export function verbForms(v: Verb): Record<string, string> {
  const out: Record<string, string> = {};
  const parts = v.f.split(' ');
  data.verbOrder.forEach((k, i) => { if (parts[i]) out[k] = parts[i]; });
  return out;
}

export function allDrills(): Drill[] {
  const out: Drill[] = [];
  const example = (lemma: string, form: string) => (data.examples as unknown as Record<string, [string, string]>)[`${lemma}:${form}`];
  for (const n of NOUNS) {
    if (n.tableOnly) continue;
    const forms = nounForms(n);
    for (const form of data.drills) {
      if (forms[form] && !form.startsWith('pres')) {
        out.push({ lemma: n.lemma, form, key: `${n.lemma}~${form}`, answer: forms[form], label: labels[form], declension: `${ordinal(n.decl)} declension`, noteId: noteFor(form), example: example(n.lemma, form) });
      }
    }
  }
  for (const v of VERBS) {
    const forms = verbForms(v);
    for (const form of data.drills) {
      if (forms[form] && form.startsWith('pres')) {
        out.push({ lemma: v.lemma, form, key: `${v.lemma}~${form}`, answer: forms[form], label: labels[form], declension: `${ordinal(v.conj)} conjugation`, noteId: 'present', example: example(v.lemma, form) });
      }
    }
  }
  return out;
}

// --- Grammar notes ---

export type Cell = { id: string; stem: string; end: string };
export type NoteExample = { before: string; hit: string; after: string; en: string };
export type Note = {
  id: string; title: string; sub: string; group: string; about: string[]; head: string[]; rows: { id: string; cells: Cell[] }[]; examples: NoteExample[];
};

// The ending is what follows the longest prefix shared with the nominative singular.
export function splitEnding(base: string, form: string): Omit<Cell, 'id'> {
  let i = 0;
  while (i < base.length && i < form.length && base[i] === form[i]) i++;
  return { stem: form.slice(0, i), end: form.slice(i) };
}

export function parseExample([lv, en]: string[]): NoteExample {
  const m = lv.match(/^(.*?)\[(.*?)\](.*)$/);
  return m ? { before: m[1], hit: m[2], after: m[3], en } : { before: lv, hit: '', after: '', en };
}

const TABLE_WORDS = ['galds', 'skapis', 'tirgus', 'māja', 'upe', 'pils'];

export function allNotes(): Note[] {
  return (data.notes as any[]).map((n) => {
    let head: string[] = n.head ?? [];
    let rows: { cells: Omit<Cell, 'id'>[] }[] = (n.rows ?? []).map((r: string[]) => ({ cells: r.map((c) => ({ stem: c, end: '' })) }));
    if (n.kind === 'case') {
      head = ['Decl.', 'Word', 'Singular', 'Plural'];
      rows = TABLE_WORDS.map((w) => {
        const noun = NOUNS.find((x) => x.lemma === w)!;
        const f = nounForms(noun);
        return { cells: [{ stem: ordinal(noun.decl), end: '' }, { stem: w, end: '' }, splitEnding(w, f[`${n.case}-sg`]), splitEnding(w, f[`${n.case}-pl`])] };
      });
    } else if (n.kind === 'verbs') {
      head = ['Conj.', 'Verb', 'I', 'you', 'he / she', 'we', 'you all'];
      rows = VERBS.filter((v) => ['dzert', 'strādāt', 'lasīt'].includes(v.lemma)).map((v) => {
        const f = verbForms(v);
        return { cells: [{ stem: ordinal(v.conj), end: '' }, { stem: v.lemma, end: '' }, ...data.verbOrder.map((k) => ({ stem: f[k], end: '' }))] };
      });
    }
    return {
      id: n.id, title: n.title, sub: n.sub, group: n.group, about: n.about, head, examples: n.examples.map(parseExample),
      rows: rows.map((r, ri) => ({ id: `r${ri}`, cells: r.cells.map((c, ci) => ({ id: `r${ri}c${ci}`, ...c })) })),
    };
  });
}

// What "varētu" shows when a learner types another ending: the one rule worth explaining automatically.
export function explainCloze(lemma: string, expected: string): { note: string; text: string } {
  if (lemma.endsWith('t') && expected === lemma.slice(0, -1) + 'tu') {
    return { note: 'conditional', text: `${expected} is the conditional, “would” or “could”: the infinitive ${lemma} loses -t and takes -tu.` };
  }
  return { note: '', text: '' };
}
