# Local song preparation

Run with Bun or Node 22+. These tools run on the Mac; the app never receives an API key.

## One-time setup

```sh
python3 -m venv .song-venv
.song-venv/bin/pip install -U yt-dlp demucs mlx-whisper   # the venv's yt-dlp is newer than most package managers'
brew install ffmpeg
export SONG_PYTHON="$PWD/.song-venv/bin/python" YT_DLP="$PWD/.song-venv/bin/yt-dlp"
export ANTHROPIC_API_KEY=...    # only for the translation pass; never written to a song pack
export ANTHROPIC_MODEL=...      # a model your Anthropic account supports
```

The first transcription downloads the Whisper large-v3 MLX weights (about 3 GB) into the Hugging Face cache.
`.song-venv/`, `songs/`, `app/songs.json` and `app/assets/songs/` are git-ignored: songs stay on your machines.

## Add a song

Lyrics and translations are supplied by you and are final: the app has no way to edit them. Put them in two
text files, one line per sung line (blank lines are ignored), with the same number of lines in each.

```sh
bun tools/song.mjs 'YOUTUBE_URL' --title 'Song title' --artist 'Artist' \
  --lyrics songs/artist/song/lyrics.txt --translations songs/artist/song/english.txt
bun tools/songs.mjs        # bundle every pack into app/songs.json and app/assets/songs/
bun exact.mjs ios          # from app/: rebuild the app
```

`song.mjs` resumes at the last finished stage: download (yt-dlp), AAC copy and vocal separation
(ffmpeg, demucs), then transcription (mlx-whisper on the vocals). Whisper is used only for timing: each
lyric word is matched to a Whisper word, tolerating misheard spellings, and a line where fewer than half the
words matched is reported as having unsure timing (`timingSure: false` in the pack).
`--lyrics` is required. `--translations` fills each line's English and stops there; without it, Claude
translates and glosses each word (needs `ANTHROPIC_API_KEY`; `--transcribe-only` skips that).

To change a lyric or translation, edit the text file and run the same command again, then `bun tools/songs.mjs`
and rebuild. A changed lyric file realigns the lines, so re-supply `--translations` with it.

## Tests

```sh
bun test ./tools/song.test.mjs ./app/tools/study.test.ts ./app/tools/queue.test.ts                   # data layer and tool tests (synthetic fixtures only)
sh tools/check.sh                           # web verify with an empty song library, then the song screens with a synthetic fixture song
```

## Grammar data

`app/endings.json` holds the noun and verb forms behind the endings drills and the grammar tables. They are
written out by hand from the standard paradigms for words the starter decks teach, **not generated from
Tezaurs**, and have not been checked by a native speaker. A test checks each form's ending against its
declension or conjugation, which catches typing slips, not wrong forms of an irregular word. A drill
is offered only after the word's own card has left the learning steps.

References: [MLX Whisper](https://github.com/ml-explore/mlx-examples/tree/main/whisper),
[Demucs](https://github.com/facebookresearch/demucs),
[yt-dlp](https://github.com/yt-dlp/yt-dlp),
[Claude Messages API](https://platform.claude.com/docs/en/api/messages/create).
