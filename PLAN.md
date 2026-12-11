# Latvian app: plan for what comes next

Personal app, never released. Goal: go from knowing words to putting them together, so I can
understand Latvian when I hear it and say things back.

## Where the app is now

- Exact app (`app/`), web + iOS. Anki-style scheduler, daily new-card limit shared by all decks.
- 26 decks bundled (core frequency + topics), CSV import for more.
- Cards carry a real example sentence (UD Latvian treebank), its English, part of speech, and
  `exampleForm`, the inflected form of the word inside the sentence, which the app highlights.
- Audio for words and sentences (edge-tts, `.tts-venv`).
- Direction toggle: Latvian first / English first.

What it trains: recognising single words. What it does not train yet: hearing real speech,
endings (cases and conjugations), word order, producing sentences.

## The idea in one line

Everything I study becomes a card in **one daily queue**, but cards come in different kinds:
words (today), sentences with a gap, song lines, and word-form drills. Songs are the source of
real, memorable sentences; the treebank is the source of grammar.

---

## 1. Songs (the headline feature)

Learn Latvian songs line by line: The Sound Poets first, then any Latvian song.

### How a song gets into the app (a local tool on my Mac, not in the app)

`tools/song.mjs <youtube-url-or-audio-file>` runs a pipeline and writes a song pack:

1. **Get audio**: `yt-dlp` (or a file I already own) → `ffmpeg` to a mono 16 kHz WAV for
   transcription plus an AAC/M4A for playback.
2. **Isolate vocals**: `demucs` splits voice from the band. Speech recognition on sung lyrics over
   a full mix is poor; on isolated vocals it is much better.
3. **Lyrics**: I supply them as `songs/<artist>/<song>/lyrics.txt`, one sung line per line,
   blank lines between verses. This text is the truth; nothing rewrites it.
4. **Timing**: Whisper (`mlx-whisper`, large-v3, `language=lv`, word timestamps) on the vocal
   track, then the pasted words are aligned to Whisper's words (fuzzy match, so Whisper's
   misheard words still find their place). Every line and word gets a start and end for
   karaoke highlighting. Lines whose timing could not be aligned confidently are flagged, and
   I can nudge them in the player (tap "line starts now" while it plays).
5. **Translate and gloss** (Claude API): for each line, a natural English translation and a
   literal word-by-word gloss; for each word, its dictionary form (lemma), meaning, and grammar
   (e.g. `mājās` → `māja`, noun fem., locative plural, "at home"). Also flag idioms and poetic
   word order, which songs are full of.
6. **Link to my decks**: any lemma that is already a card links to it; the rest are candidates
   for new cards.
7. **Write** `songs/<artist>/<song>/song.json` + `audio.m4a`, then bundle into the app the same
   way the starter decks are bundled (`tools/songs.mjs` → `app/songs.json`).

Copyright: songs and lyrics stay on my own devices. The song packs are git-ignored and never
shipped or shared.

### Song pack shape

```
Song   { id, title, artist, album, year, audio, lines: Line[] }
Line   { id, start, end, timingSure, lv, en, literal, note, words: Word[] }
Word   { surface, start, end, lemma, gloss, grammar, cardId? }
```

### In the app

- **Songs list**: cover, artist, title, how many lines learnt ("12 / 34 lines").
- **Song player (karaoke)**: audio with the current line large, the next line faded below,
  the current word highlighted as it is sung. English under each line, hidden until I tap.
  Tap a word → sheet with lemma, meaning, grammar, its example sentence from my decks,
  "add to deck" button. Loop a line; slow to 0.75×.
- **Line study** (song lines become cards in the daily queue):
  - *Listen*: play the line, I say what it means, reveal Latvian + English, grade.
  - *Gap*: line shown with one word blanked, audio plays, type or pick the word.
  - *Order*: the line's words shuffled as tiles, arrange them while the clip plays.
  - *Sing back* (later): record myself over the instrumental (demucs gives me that too).
- **Progress per song**: a song is "learnt" when all its lines are past the learning steps.
  End goal: play the whole song with English hidden and understand it.

---

## 2. Sentence cards from what I already have (quick win)

Every word card already has a real sentence and knows where the word sits in it. Use that:

- **Cloze**: show the sentence with the word blanked and the lemma in brackets
  (`Kad tas ___ būt? (varēt)`), type the form. Grades on the exact ending, which trains cases
  and conjugations with no new data.
- **Listening**: play the sentence audio, I type or reveal. Audio already exists.
- **Sentence first**: a toggle that shows the whole sentence as the question instead of the
  word.

A word card unlocks its cloze card once the word is past learning, so cloze never asks about a
word I have not met.

## 3. Endings drills (Latvian grammar)

Latvian lives in its endings (7 cases, 6 noun declensions, 3 verb conjugations). Two kinds of
drill, both scheduled like cards:

- **Form drill**: `māja` → locative singular? → `mājā`. Generated from the inflection tables in
  Tezaurs (already a source for the decks), only for words I already know.
- **Treebank cloze**: real sentences from UD LVTB with one inflected word blanked. The treebank
  is annotated with case, number, tense, person, so I can ask for drills by topic
  ("dative only", "past tense only").
- **Grammar notes**: a short reference screen per topic (each case: what it is for, endings by
  declension, three examples). Drills link to the note that explains them.

## 4. Today screen (ties it together)

Home becomes one place to start:

- One **Study** button that works through everything due across decks, songs and drills, mixed.
- Small counts per kind (words · sentences · song lines · endings).
- Streak and a 7-day bar of minutes studied: just for me, no gamification beyond that.
- "Continue song": the last song I was in.

## 5. Later, if the rest sticks

- **Reading**: paste any Latvian text (news, a lyric, a message), tap words for gloss, add to
  deck. Same gloss pipeline as songs.
- **Talk to Claude**: short role-plays in Latvian at my level (only words I know + a few new),
  corrections shown inline after each reply, new words offered as cards.
- **Podcasts / radio clips** through the same song pipeline (it works for speech too).

---

## Build order

| Phase | What | Why first |
|---|---|---|
| 1 | Card kinds in the scheduler + cloze + listening cards from existing data | No new data, big step from words to sentences |
| 2 | Song pipeline (tool) for one Sound Poets song, end to end | Proves the hardest part: alignment and gloss quality |
| 3 | Songs list + karaoke player + word sheet | Makes songs usable before they are studyable |
| 4 | Song lines as cards (listen, gap, order) | Puts songs into the daily queue |
| 5 | Today screen | Needed once there are several kinds of card |
| 6 | Endings drills + grammar notes | Uses Tezaurs + treebank |
| 7 | Reading, talk to Claude | Only if 1 to 6 get used daily |

Decided (2026-11-23):
- **Lyrics**: I provide the real lyrics for each song. Whisper is used only for timing.
  No AI-suggested corrections to the lyrics.
- **Claude API**: yes, a key on the Mac, used by the song tool only. The app stays offline.
- **Audio**: `yt-dlp`.

---

## Brief for Claude Design

Paste this section into Claude Design.

**App**: a personal Latvian learning app for iPhone (also runs on the web). One user, me. Calm,
focused, readable; Latvian diacritics (ā č ē ģ ī ķ ļ ņ š ū ž) must look good at every size.
Light and dark mode. No gamification beyond a small streak.

**Screens to design**

1. **Today (home)**: one big Study button with what is due, split into words / sentences /
   song lines / endings. Continue-song card. Small 7-day activity bar. Links to Decks, Songs,
   Grammar.
2. **Decks**: list of decks with "3 due · 2 learning · 10 new" or "Done for today". Exists
   today; restyle to match.
3. **Word card** (exists): front = word; back = meaning, part of speech, example sentence with
   the card's word highlighted, English under it, play buttons for word and sentence. Grade
   buttons Again / Hard / Good / Easy with their intervals.
4. **Cloze card**: sentence with a blank and the lemma hint, text field, then the answer with
   my typing compared letter by letter (wrong ending shown clearly).
5. **Songs list**: album art, title, artist, progress "12 / 34 lines".
6. **Song player (karaoke)**: current line large with the sung word highlighted, next line
   faded, English hidden behind a tap, controls for play, loop line, 0.75× speed, previous /
   next line. A line whose timing is unsure gets a small marker; while it plays, a
   "line starts now" button lets me re-time it.
7. **Word sheet** (bottom sheet from tapping a word anywhere): surface form, lemma, meaning,
   grammar (e.g. "noun, fem., locative pl."), example sentence, "Add to deck".
8. **Song line card**: three variants: listen (audio first, reveal text), gap (one word
   blank), order (word tiles to arrange).
9. **Endings drill**: lemma + requested form ("māja → locative sg."), answer field, result,
   link to the grammar note.
10. **Grammar note**: one case or tense: what it is for, an endings table by declension,
    three examples.

**States to include**: empty (no songs yet), done for today, a line with unsure timing, wrong
answer on a cloze, long Latvian line wrapping to three lines in the player.
