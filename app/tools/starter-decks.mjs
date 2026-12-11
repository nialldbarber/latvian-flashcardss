// Rebuilds starter-decks.json (the decks the app ships) from ../decks/*.csv.
// Run after the CSVs are regenerated: bun tools/starter-decks.mjs
// A card's wordAudio / sentenceAudio is the path of its recording when tools/audio.mjs
// has made one (assets/audio/...), and "" otherwise.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCsv } from '../app.ts';
import { audioPath } from './audio-path.mjs';

const DECKS = [
  ['01-basics.csv', 'Basics'],
  ['02-core-1.csv', 'Core words 1–100'],
  ['03-core-2.csv', 'Core words 101–200'],
  ['04-core-3.csv', 'Core words 201–300'],
  ['05-topic-basics.csv', 'Basics (topic)'],
  ['06-topic-numbers.csv', 'Numbers'],
  ['07-topic-verbs.csv', 'Verbs'],
  ['08-topic-adjectives.csv', 'Adjectives'],
  ['09-topic-sport.csv', 'Sport'],
  ['10-topic-animals.csv', 'Animals'],
  ['11-topic-countries.csv', 'Countries'],
  ['12-topic-body.csv', 'Body'],
  ['13-topic-house.csv', 'House'],
  ['14-topic-food.csv', 'Food'],
  ['15-topic-school.csv', 'School'],
  ['16-topic-nature.csv', 'Nature'],
  ['17-topic-transportation.csv', 'Transportation'],
  ['18-topic-city.csv', 'City'],
  ['19-topic-hospital.csv', 'Hospital'],
  ['20-topic-jobs.csv', 'Jobs'],
  ['21-topic-business.csv', 'Business'],
  ['22-topic-devices.csv', 'Devices'],
];
const app = resolve(import.meta.dir, '..');
const dir = resolve(app, '../decks');

const readDeck = (file) => parseCsv(readFileSync(resolve(dir, file), 'utf8'));

/** Every card of every starter deck, as parseCsv reads it. */
export const readStarterCards = () => DECKS.flatMap(([file]) => readDeck(file));

const recorded = (kind, text) => {
  const path = text === '' ? '' : audioPath(kind, text);
  return path !== '' && existsSync(resolve(app, path)) ? path : '';
};

export function buildStarterDecks() {
  const decks = DECKS.map(([file, title], d) => ({
    id: `starter-${d + 1}`,
    title,
    cards: readDeck(file).map((c, i) => ({
      id: String(i + 1),
      ...c,
      wordAudio: recorded('word', c.front),
      sentenceAudio: recorded('sentence', c.exampleLv),
    })),
  }));
  writeFileSync(resolve(app, 'starter-decks.json'), JSON.stringify(decks, null, 1) + '\n');
  const cards = decks.flatMap((d) => d.cards);
  console.log(decks.map((d) => `${d.title}: ${d.cards.length}`).join('\n'));
  console.log(`recorded: ${cards.filter((c) => c.wordAudio).length} words, ${cards.filter((c) => c.sentenceAudio).length} sentences`);
}

if (import.meta.main) buildStarterDecks();
