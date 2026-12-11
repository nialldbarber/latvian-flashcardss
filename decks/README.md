# Starter decks

Four decks, 360 cards. Columns: `front,back,example_lv,example_en,note,example_form`.
The app reads columns by position, so the order must not change.

| File | Cards | Contents |
|---|---|---|
| `01-basics.csv` | 60 | Function words: pronouns, prepositions, conjunctions, particles |
| `02-core-1.csv` | 100 | Most frequent nouns, verbs, adjectives, adverbs, numbers (rank 1-100) |
| `03-core-2.csv` | 100 | Rank 101-200 |
| `04-core-3.csv` | 100 | Rank 201-300 |
| `review-flagged.csv` | 44 | Rows a native speaker should check, with a `correction` column to fill in |

## Where each column comes from

- **front**: dictionary form (lemma) from the UD Latvian LVTB treebank, where lemmas are manually verified. Every word was also checked to exist as a headword in the Tezaurs word list.
- **example_lv**: a real sentence copied verbatim from the UD Latvian LVTB treebank. None were written by an AI. Five cards have no example because no short, suitable sentence existed.
- **note**: part of speech and noun gender, taken from the treebank annotation.
- **example_form**: the exact form of the card's word as it appears in `example_lv` (for example `saka` on the card `sacīt`), taken from the treebank annotation. Latvian words change their endings, so about half of the examples show the word in a form other than the dictionary form. This column lets the app highlight it. Empty when there is no example.
- **back** and **example_en**: written by Claude. These are NOT from a dictionary and have not been checked by a native speaker. `review-flagged.csv` lists the rows Claude was least sure of.

## Word order

Ranked by frequency in film and TV subtitles (OpenSubtitles 2018), with each word form mapped to its dictionary form using the treebank. About 40 words were removed by hand: feminine duplicates, mis-tagged forms, and crude or film-genre words that subtitles over-represent (the list is `DROP` in `build/select.py`).

## Sources and licences

- UD Latvian LVTB v2.19, CC BY-SA 4.0: https://github.com/UniversalDependencies/UD_Latvian-LVTB
- Tezaurs open data (older GitHub snapshot), CC BY-SA 4.0: https://github.com/LUMII-AILab/Tezaurs
- OpenSubtitles frequency list, CC BY-SA 4.0 per its repository: https://github.com/hermitdave/FrequencyWords

The example sentences are CC BY-SA 4.0 content. If the decks ship inside the app, they need attribution and the deck data stays under the same licence.

## Rebuilding

`build/cards.tsv` is the hand-edited source (word, meaning, example, translation, flag). After editing it:

    python3 build/rank.py <data-dir> candidates.json
    python3 build/select.py candidates.json <data-dir>/tezaurs/wordnet/core_wn_mapping.json selected.json 0 0
    python3 build/build.py <data-dir> build/cards.tsv selected.json .

`<data-dir>` holds `ud/` and `tezaurs/` (clones of the two repositories above) and `lv_50k.txt`.
`build.py` refuses to write if an example is not word-for-word in the treebank or does not contain the card's word.
