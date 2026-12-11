// Where a card's recording lives. The file is named after its text, so a deck
// rebuild that moves or rewords a card never plays the wrong recording.
import { createHash } from 'node:crypto';

/** kind: 'word' (Azure) or 'sentence' (ElevenLabs). The path is relative to the app. */
export const audioPath = (kind, text) =>
  `assets/audio/${kind}/${createHash('sha1').update(text.normalize('NFC')).digest('hex').slice(0, 12)}.mp3`;
