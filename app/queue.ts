// One daily queue over every kind of card: choosing what is next, counting what is left.
import { progressKey, type Progress, type ProgressFile } from './schedule';
import { LINE_KINDS, practicable, songDeckId, type Song } from './songs';
import { allDrills, type Drill } from './endings';

export type Group = 'word' | 'sentence' | 'song' | 'ending';
const GROUPS: Group[] = ['word', 'sentence', 'song', 'ending'];

// Something that can be asked: its schedule lives at `key` in the progress file.
export type Unit<T = unknown> = { key: string; group: Group; type: string; deck: string; id: string; unlocked: boolean; payload: T };

export type Picked<T = unknown> = { unit: Unit<T>; p: Progress | undefined };

// What is due today in Anki's order: learning cards whose wait is over, then due reviews (most overdue
// first), then new cards up to the allowance. With nothing else left, learning cards come before their
// wait is over. `mix` deals new cards one group at a time so a day is not all words.
export function select<T>(units: Unit<T>[], progress: ProgressFile, at: number, day: number, allowance: number, mix = false, turn = 0) {
  const learning: Picked<T>[] = [], due: Picked<T>[] = [], unseen: Unit<T>[] = [];
  for (const unit of units) {
    const p = progress[unit.key];
    if (!p) { if (unit.unlocked) unseen.push(unit); }
    else if (p.state !== 'review') learning.push({ unit, p });
    else if (p.due <= day) due.push({ unit, p });
  }
  learning.sort((a, b) => a.p!.due - b.p!.due);
  due.sort((a, b) => a.p!.due - b.p!.due);
  let order = unseen;
  if (mix) {
    const lists = GROUPS.map((g) => unseen.filter((u) => u.group === g));
    order = [];
    for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) order.push(l[i]);
  }
  const fresh = order.slice(0, allowance);
  // Which new card is next: with `mix`, the groups take turns (`turn` counts the cards answered), so a day is not all words.
  let nextFresh = fresh[0];
  if (mix) for (let k = 0; k < GROUPS.length; k++) {
    const hit = fresh.find((u) => u.group === GROUPS[(turn + k) % GROUPS.length]);
    if (hit) { nextFresh = hit; break; }
  }
  const next: Picked<T> | undefined =
    learning[0] && learning[0].p!.due <= at ? learning[0] : (due[0] ?? (nextFresh ? { unit: nextFresh, p: undefined } : learning[0]));
  return { next, fresh, learning, due, newCount: fresh.length, learnCount: learning.length, dueCount: due.length };
}

export type Tally = { words: number; sentences: number; songLines: number; endings: number; total: number; minutes: number };
export const SECONDS_PER_CARD = 25;

export function tally(sel: ReturnType<typeof select>): Tally {
  const count = (g: Group) => [...sel.learning.map((x) => x.unit), ...sel.due.map((x) => x.unit), ...sel.fresh].filter((u) => u.group === g).length;
  const total = sel.learnCount + sel.dueCount + sel.newCount;
  return {
    words: count('word'), sentences: count('sentence'), songLines: count('song'), endings: count('ending'), total,
    minutes: Math.ceil((total * SECONDS_PER_CARD) / 60),
  };
}

// --- Units that are not word cards ---

export type LineUnit = { song: Song; lineId: string; kind: string };
export function songUnits(songs: Song[], progress: ProgressFile): Unit<LineUnit>[] {
  const out: Unit<LineUnit>[] = [];
  for (const song of songs) {
    const deck = songDeckId(song.id);
    for (const line of song.lines) {
      for (const kind of LINE_KINDS) {
        if (!practicable(line, kind, song)) continue;
        const listen = progress[progressKey(deck, line.id, 'listen')];
        out.push({ key: progressKey(deck, line.id, kind), group: 'song', type: kind, deck, id: line.id, unlocked: kind === 'listen' || listen?.state === 'review', payload: { song, lineId: line.id, kind } });
      }
    }
  }
  return out;
}

// Lines whose first (listen) card has left the learning steps.
export function learntLines(songId: string, lineIds: string[], progress: ProgressFile): Set<string> {
  const deck = songDeckId(songId);
  return new Set(lineIds.filter((id) => progress[progressKey(deck, id, 'listen')]?.state === 'review'));
}

export type EndingUnit = { drill: Drill; cardId: string; deckId: string };
export function endingUnits(known: Map<string, { deck: string; card: string }>, progress: ProgressFile): Unit<EndingUnit>[] {
  const out: Unit<EndingUnit>[] = [];
  for (const drill of allDrills()) {
    const k = known.get(drill.lemma);
    const key = progressKey('endings', drill.key, 'form');
    // A drill already started stays in the queue; a new one needs the word to be known.
    out.push({ key, group: 'ending', type: 'ending', deck: 'endings', id: drill.key, unlocked: k !== undefined, payload: { drill, cardId: k?.card ?? '', deckId: k?.deck ?? '' } });
  }
  return out;
}
