# Project Environment

Exact application in app/: app.contract UI, app.ts data module, app.forma theme.
Not React Native or standalone native iOS/Android. Targets web and generated iOS host,
bundle com.example.app-247e69, minimum iOS 17; iPhone and iPad.
Bun: /Users/niallbarber/.bun/bin/bun; Node 22.13.0; no Metro.
From app/: bun exact.mjs contract build app.contract --json --errors-only;
bun exact.mjs verify (web tests); bun exact.mjs ios (native build).
Use Argent for simulator interaction (higher priority than Exact's simulator driver).
Environment inspector ran 2026-11-23. Do not repeat.

# Active implementation

User requests implementing all designs in attached HTML and PLAN.md, not another plan.
Attachment: /Users/niallbarber/.t3/userdata/attachments/d4402b63-983b-4bbc-911d-b0ea0dfbb508-74d69ed4-36fe-4fc6-a2c2-02a901223af1-html.html
18 screen/state boards, paired light/dark. Nested __bundler/manifest gzip/base64 HTML
and __bundler/template JSON strings; decode to inspect, don't print asset blobs.
Theme: burgundy, Inter UI, Literata Latvian text; currently Georgia fallback in implementation.
Keep existing progress keys for word cards; sentence kinds append :cloze or :listening.
User authorizes Claude Sonnet 5.5 handoff when Astra allowance exhausted. Catalog confirmed
claudeAgent provider, claude-sonnet-5-5. Parent cannot see remaining account allowance.
No git repository at workspace root. Original app.ts/contract backed up under app/.exact/.

## Checkpoint: 2026-11-23, implementation in progress

Written:
- app/app.forma: design export light/dark colors.
- app/app.contract: three study modes, cloze input and Latvian letter buttons,
  letter-aligned answer comparison, neutral review buttons; serif via Georgia fallback.
- app/app.ts: kind-specific progress keys, eligibility and Unicode answer comparison;
  original word keys unchanged; malformed cloze spans excluded.
- app/tools/study.test.ts: 3 passing scheduler/eligibility/Unicode tests.
- tools/song.mjs + song-transcribe.py: checkpointed yt-dlp/ffmpeg/demucs/mlx-whisper/
  Claude pipeline. Needs real-song execution and integration with UI lyric edits.
- tools/songs.mjs: bundle local song packs/audio; app/songs.json currently empty.
- tools/song.test.mjs: 2 passing tests; tools/README.md usage and official source links.
- .gitignore: personal media and API keys excluded (workspace root isn't git).

Web verification with CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':
12 existing tests passed; normal light/dark sizes and AX passed. Largest text found
mode buttons clipping; fixed with wrapping and rem flex basis. New cloze contract test
appended after that run. Second verification currently running (exec session 6735).
Pinned Playwright shell is absent. Plain node on shell is old; use bun for tools.

Still required to fulfill user request:
- Finish/verify phase 1; catch new test or accessibility issues.
- Implement Today (real aggregate counts, global queue, activity, continue song),
  new tab navigation, full deck restyle.
- Song list, empty state, player with real timeupdate/fastSeek loop/speed controls,
  checked badges, suggestion accept/dismiss, line editor, persistent edits and a
  concrete export/import path for regloss. Word sheet, add word to a personal deck.
- Song listen/gap/order exercises in common scheduler; handle repeated word tiles.
- Grammar notes and endings drill with truthful verified data (not invented forms).
- Actual iOS build and Argent visual/functional tests; app share per app/AGENTS.md
  only when ready, respecting higher-priority permissions for uploads.
- Do not ship fake design sample songs/counters as real data.
- Record changes and validation, report remaining external blockers honestly.

User was asked asynchronously which song/YouTube URL to use for first real import;
no reply yet. No secrets requested or exposed. API presence hasn't been checked.

Argent available. list-devices called: booted iPhone 18 Pro UDID
3E9F1E99-73ED-4A9D-9EE8-E7672CFCE576. No interactions or server starts yet.
Skills read: argent-test-ui-flow, argent-device-interact, argent-ios-simulator-setup.
Use native describe frame centers for taps. No raw simctl. Do not use physical phone.

## Checkpoint 2 (Sonnet 5.5 continuation): design decoded + architecture decided

Decoded design inners (nested bundle: each board's template is in its manifest page) are at
/private/tmp/claude-501/-Users-niallbarber-Developer-latvian-flashcards/541635c3-6618-4254-81ec-e30c92b9eb1d/scratchpad/design/inner-<id>.html ; slim printer: /private/tmp/claude-501/-Users-niallbarber-Developer-latvian-flashcards/541635c3-6618-4254-81ec-e30c92b9eb1d/scratchpad/slim.py (python3 -I). Don't re-decode.
Design facts: tabs Today / Decks / Songs / Grammar (app-drawn nav). Headings Literata serif 34px
(Georgia fallback; no font files shipped), body Inter (system). Tokens already in app.forma.
Today: date + streak pill, big card (due count + "about N min", 4 counts words/sentences/song lines/endings,
filled Study button), Continue-song card, This week 7-day bars. Done state: check, "Done for today",
"Learn N more new words", song card says "Just listen". Decks: list card rows "N due · N learning · N new"
or green "Done for today". Songs list: cover, title, artist·year, progress bar, "12 / 34 lines", Unchecked/Learnt
pill, footer hint with tools/song.mjs; empty: 3 steps card. Player: back, title, "artist · line 7 of 34",
Unchecked pill, prev line faded / current 32px serif with current word accent+underline / next faded, dashed
"Tap for English", scrubber with line window, controls loop/prev/play/next/0.75x. Unchecked line has warn dot,
wavy underline on suspect word; suggestion card (strike old -> new, reason, Accept/Dismiss); "Long press a line
to edit". Edit sheet: play line (vocals), 0.75x, textarea Latvian, "Whisper heard: ...", diacritic buttons, switch
"Mark line as checked" + "re-glossed next time you run song.mjs --regloss". Word sheet: surface, from lemma · gloss,
tags (pos/def/gender/case), why-sentence, grammar link, example + audio, "Add X to deck" -> deck "Song words".
Cards: progress bar "8 / 47" + X; word back (48px serif, meaning, pos, example highlighted); cloze typing
(accent underline gap, lemma chip + meaning, input+Check, 11 diacritic keys), cloze wrong (tiles you/answer, explanation
+ grammar link, "Wrong ending" pill); song line listen (waveform, 0.75x, play, replay, "Reveal"), gap (2x2 option
buttons + "Type it instead"), order (slots + tiles, Clear/Check); endings drill (lemma, declension, requested
form pill, answer field, Correct, example, grammar link, grade row); grammar note (Locative: what it's for,
endings by declension table 1st galds..6th pils, 3 examples).
Decisions: data module keeps song edits in app:/data/songstate.json (lv edits, checked, dismissed suggestions, last song),
activity.json (per-day cards + est. ms) for streak/week; song line cards = pseudo-decks (id song-<songId>), kinds
listen -> unlocks gap/order; only CHECKED lines become cards. Endings from curated hand-verified paradigm table
(app/endings.json built from tools/endings.mjs? no: shipped JSON + unit test of paradigm rules); Tezaurs/UD data is NOT
on this machine (only decks/build refs), so forms are curated standard paradigms flagged for native review.
Regloss bridge: app "Copy edits" (copyText of JSON) -> on Mac: pbpaste | bun tools/song-edits.mjs (writes lv/checked
into songs/*/song.json, then song.mjs --regloss). Audio element supports paused/currentTime/timeupdate/playbackRate/loop,
fastSeek(id,s), load(id).
Last web verify (before this checkpoint): 1 problem + 1 failed test (not yet inspected: see app/.exact/verify/*.png, runs.jsonl).

## Checkpoint 3 (2026-11-23 ~15:40): UI + data layer written, 16 web contract tests pass
Done: app/schedule.ts, queue.ts, songs.ts, endings.ts(+endings.json), app.ts rewritten (units/queue/studyNext/overview/songs/edits/addWord/
wordInfo/grammar), app.contract rewritten (tabs Today/Decks/Songs/Grammar, mixed+deck study with one view, player, edit sheet,
word sheet, grammar notes, endings), app.test.contract updated + 3 new tests; tools/queue.test.ts (8 tests) pass with study.test.ts.
Run web tests: cd app; CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' bun exact.mjs test  (verify = + checks).
Real song: https://www.youtube.com/watch?v=F8P3Vunb_fA = "Kalniem pāri" by The Sound Poets (yt-dlp metadata, 229 s).
Pipeline venv: .song-venv (yt-dlp 2026.10.26 [brew's 2025.06 failed with 'not available on this app'], demucs, mlx-whisper installed).
songs/d066bd736400353a has source.m4a, audio.m4a, separated/, vocals-16k.wav; whisper large-v3 model downloading (HF cache ~3GB),
background run: SONG_PYTHON=.song-venv/bin/python bun tools/song.mjs URL --title 'Kalniem pāri' --artist 'The Sound Poets' --transcribe-only
(log songs/pipeline.log). No ANTHROPIC_API_KEY set: translation pass needs request_secret (not yet asked). app/songs.json is [] (keep real
song out unless user's own local bundle; fixture song only for tests).
TODO: song.mjs YT_DLP env override; tools/song-edits.mjs (+test); fixture-song contract tests (fixtures/ + tools/test-songs.sh);
fonts (Literata) optional; verify (a11y, large text, dark); iOS build + Argent; docs README/MEMORY; fix verify problems.

## Checkpoint 4 (~16:05): real song imported, iOS verified by Argent
- Real song pipeline ran end to end on https://www.youtube.com/watch?v=F8P3Vunb_fA ("Kalniem pāri", The Sound Poets, 3:49):
  yt-dlp (venv) -> ffmpeg -> demucs vocals -> mlx-whisper large-v3 -> Claude (claude-sonnet-5-5, key via request_secret file, never stored) ->
  songs/d066bd736400353a/song.json (20 lines, ALL unchecked; whisper garbles the sung Latvian; suggestions kept separate). tools/songs.mjs bundled it to
  app/songs.json + app/assets/songs/ (git-ignored, personal). song.mjs now strips commentary from suggestions (cleanSuggestion).
- app/songs.json currently holds the real song (local). Web tests need an EMPTY songs.json: always run `sh tools/check.sh` (swaps in [] then a
  synthetic fixture song, restores). Never run builds while check.sh runs.
- iOS: `cd app && bun exact.mjs ios` (~1 min), then Argent reinstall-app with
  app/target/clients/41d471f20ceb9424d26f19d2/com.example.app-247e69/ios-simulator/aarch64-apple-ios-sim/embedded/development/standalone/Latvian Flashcards.app
  (udid 3E9F1E99-73ED-4A9D-9EE8-E7672CFCE576). Verified on device: Today, decks study, grammar note, songs list/empty, player real audio,
  line loop at 0.75x, karaoke word highlight, accept suggestion, edit sheet + checked, song listen card with line audio.
- Literata bundled (app/assets/fonts, OFL, merged latin+latin-ext static instances); AccentColor burgundy in app.forma.
- Not done / limits: word sheet only from player (not study cards); no `share` (would upload copyrighted audio); Tezaurs data absent so endings
  forms are hand-written paradigms (native review pending); Whisper lyrics need the user's ear.

## Checkpoint 5 (~17:00): implementation complete; web check blocked only by Chrome stalls
- Final state: all scope implemented (see Checkpoint 3/4). Unit tests: `bun test tools/ app/tools/` (15 pass).
- Web contract tests: 16/16 passed on code up to the queue-rotation change; song fixture 5/5 passed. After the last edits (Today test now expects
  word, sentence, 3 words, relearning sentence; done == 6; sentence-prompt padding) the full `sh tools/check.sh` was attempted 3 times: the page
  never booted once, and twice a different test hit "Runtime.evaluate did not answer" (Chrome CDP timeout). Chrome logs CVDisplayLinkCreateWithCGDisplay
  errors, so this Mac's display session is degraded; load average was ~19 during one run. No assertion failure remained. RERUN `sh tools/check.sh`
  (use polling, takes 2-15 min) when the machine is calm.
- Real song files are in place (app/songs.json, app/assets/songs/d066...). check.sh and manual test swaps always restore them: verify with `head app/songs.json`.
- iOS simulator has the latest build installed (pre queue-rotation? no: rebuilt after rotation fix, before the last contract padding/test edits).
  Rebuild `cd app && bun exact.mjs ios` + Argent reinstall before final hand-off if contract changed.
- Not run: `verify ios` / `share` (Argent preferred; share would upload copyrighted audio).

## Parent final verification (2026-11-23)
- Installed Playwright's pinned chromium-headless-shell with Node 22 CLI; desktop Chrome caused the CDP/display failures.
- `env -u CHROME sh tools/check.sh` now completes: 16 core contract tests + 5 song fixture tests pass.
- Fixed word example clipping at maximum text (line-height + bottom padding) and player fixed-controls warning (metadata inside scroller).
- Final verify: CLEAN, light/dark at 390x844 and 1280x900, AX, reload, 26 largest-text screens all pass (112.6s).
- All 15 app-specific unit tests pass. The earlier 82 count included vendored framework tests; README uses explicit test paths now.
- Real Kalniem pāri pack restored after tests (20 unchecked lines). No credentials in docs.
- Word sheet also manually checked on iOS by parent, including existing-deck example and audio buttons.
- Final iOS layout rebuild underway, log /tmp/latvian-ios-final-layout.log.
- Corrected README: regloss restores translation/meanings, NOT edited-word audio alignment.
- Final iOS build succeeded; installed fresh test-simulator build and opened Today and real song player successfully after layout fixes. Simulator left on player, stopped scoped Argent automation services.
- Final report: 15 unit tests, 16 core web flows, 5 song web flows pass; web verify clean. iOS core flows manually exercised; dark/largest native UI, endings/gap/order native paths not all individually exercised (covered on web).

## Environment inspector 2026-11-24
{"framework":"Exact","is_react_native":false,"is_native_ios":false,"is_native_android":false,"platforms":["web","generated iOS"],"bundle_id":"com.example.app-247e69","metro":null,"build_ios":"cd app && bun exact.mjs ios","verify_web":"env -u CHROME sh tools/check.sh","interaction":"Argent"}

## 2026-11-24: song lyrics and translations are final
User supplied English for "Kalniem pāri" (in songs/d066bd736400353a/song.json and app/songs.json) and removed in-app editing:
no editline route, Copy edits, checked/unchecked, stale or songstate lines; tools/song-edits.mjs and --regloss deleted.
song.mjs now requires --lyrics and takes --translations (one English line per lyric line). Web verify 16 + song tests 5 pass; iOS not rebuilt.
