// Records the starter decks: each word with Azure's Latvian voice, each example
// sentence with ElevenLabs. Only missing files are made, so it is safe to run again.
//
//   bun tools/audio.mjs               words and sentences
//   bun tools/audio.mjs words         words only
//   bun tools/audio.mjs sentences     sentences only
//   bun tools/audio.mjs --limit 10    at most 10 new files of each kind (a trial run)
//   bun tools/audio.mjs --prune       also delete recordings no card uses any more
//
// Settings are read from tools/.env (KEY=value lines) or the environment:
//   ELEVENLABS_API_KEY    required for sentences
//   ELEVENLABS_VOICE_ID   optional; otherwise the first voice in the account
//   ELEVENLABS_MODEL      optional; default eleven_v3 (must be a model that lists Latvian)
//   AZURE_SPEECH_KEY, AZURE_SPEECH_REGION   optional; without them the words come from
//                         the same Azure voices through the keyless edge-tts tool
//                         (python3 -m venv ../.tts-venv && ../.tts-venv/bin/pip install edge-tts; it cannot live inside app/)
//   AZURE_VOICE           optional; default lv-LV-EveritaNeural (lv-LV-NilsNeural is the male voice)
//
// Afterwards it rebuilds starter-decks.json, which is what tells the app a card has audio.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { audioPath } from './audio-path.mjs';
import { buildStarterDecks, readStarterCards } from './starter-decks.mjs';

const app = resolve(import.meta.dir, '..');
const envFile = resolve(import.meta.dir, '.env');
const env = { ...process.env };
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const args = process.argv.slice(2);
const only = args.find((a) => a === 'words' || a === 'sentences');
const limit = args.includes('--limit') ? Number(args[args.indexOf('--limit') + 1]) : Infinity;
const prune = args.includes('--prune');

const cards = readStarterCards();
const words = [...new Set(cards.map((c) => c.front))];
const sentences = [...new Set(cards.map((c) => c.exampleLv).filter(Boolean))];

// The Azure voice is about 8 dB quieter than ElevenLabs, so the words are raised to match
// (ffmpeg, when it is installed; a limiter keeps the loudest ones from clipping).
async function louder(bytes) {
  const ffmpeg = Bun.which('ffmpeg');
  if (!ffmpeg) return bytes;
  const p = Bun.spawn(
    [ffmpeg, '-v', 'error', '-i', 'pipe:0', '-af', 'volume=8dB,alimiter=limit=0.9', '-ac', '1', '-b:a', '48k', '-f', 'mp3', 'pipe:1'],
    { stdin: bytes, stdout: 'pipe', stderr: 'pipe' },
  );
  const out = new Uint8Array(await new Response(p.stdout).arrayBuffer());
  if ((await p.exited) !== 0) throw new Error(`ffmpeg: ${(await new Response(p.stderr).text()).trim().slice(-200)}`);
  return out;
}

// ---- Azure (words) ----
const azureVoice = env.AZURE_VOICE || 'lv-LV-EveritaNeural';
const xml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function azure(text) {
  if (env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION) {
    const res = await fetch(`https://${env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': env.AZURE_SPEECH_KEY,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'flashcard-audio',
      },
      body: `<speak version="1.0" xml:lang="lv-LV"><voice name="${azureVoice}">${xml(text)}</voice></speak>`,
    });
    if (!res.ok) throw new Error(`Azure ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  const local = resolve(import.meta.dir, '../../.tts-venv/bin/edge-tts');
  const bin = existsSync(local) ? local : Bun.which('edge-tts');
  if (!bin) throw new Error('No AZURE_SPEECH_KEY and no edge-tts: see the top of tools/audio.mjs.');
  const tmp = resolve(app, 'target', `tts-${process.pid}-${Math.random().toString(36).slice(2)}.mp3`);
  const p = Bun.spawn([bin, '--voice', azureVoice, '--text', text, '--write-media', tmp], { stdout: 'ignore', stderr: 'pipe' });
  if ((await p.exited) !== 0) throw new Error(`edge-tts: ${(await new Response(p.stderr).text()).trim().slice(-200)}`);
  const bytes = readFileSync(tmp);
  unlinkSync(tmp);
  return bytes;
}

// ---- ElevenLabs (sentences) ----
const elevenModel = env.ELEVENLABS_MODEL || 'eleven_v3';
let elevenVoice = env.ELEVENLABS_VOICE_ID;

async function eleven(text) {
  const key = env.ELEVENLABS_API_KEY;
  elevenVoice ??= await (firstVoice ??= findVoice(key));
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${elevenVoice}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: elevenModel, language_code: 'lv' }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return new Uint8Array(await res.arrayBuffer());
}

let firstVoice;
async function findVoice(key) {
  {
    const res = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': key } });
    if (!res.ok) throw new Error(`ElevenLabs voices ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const first = (await res.json()).voices?.[0];
    if (!first) throw new Error('The ElevenLabs account has no voices: set ELEVENLABS_VOICE_ID.');
    console.log(`ElevenLabs voice: ${first.name} (${first.voice_id}); set ELEVENLABS_VOICE_ID to choose another.`);
    return first.voice_id;
  }
}

// ---- run ----
async function record(kind, texts, speak, workers) {
  const missing = texts.filter((t) => !existsSync(resolve(app, audioPath(kind, t))));
  const todo = missing.slice(0, limit);
  console.log(`${kind}: ${texts.length - missing.length} of ${texts.length} already recorded, ${todo.length} to make now`);
  let done = 0;
  let failed = 0;
  let stop = '';
  const next = async () => {
    for (let text; !stop && (text = todo.shift()) !== undefined; ) {
      try {
        let bytes;
        for (let attempt = 1; ; attempt++) {
          try { bytes = await speak(text); break; }
          catch (e) {
            // A refused key, an exhausted quota or an unknown model will not get better.
            if (/ (401|402|403|404|422)[: ]|No AZURE|no voices/.test(e.message)) { stop = e.message; throw e; }
            if (attempt === 3) throw e;
            await Bun.sleep(1500 * attempt);
          }
        }
        if (bytes.length < 400) throw new Error('the recording came back empty');
        const out = resolve(app, audioPath(kind, text));
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(`${out}.part`, bytes);
        renameSync(`${out}.part`, out);
        if (++done % 25 === 0) console.log(`  ${kind}: ${done}`);
      } catch (e) {
        failed++;
        console.error(`  ${kind} failed: "${text}": ${e.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: workers }, next));
  if (stop) console.error(`${kind}: stopped early. ${stop}`);
  console.log(`${kind}: ${done} made${failed ? `, ${failed} failed` : ''}`);
  return failed;
}

let failed = 0;
if (only !== 'sentences') failed += await record('word', words, (t) => azure(t).then(louder), 6);
if (only !== 'words') {
  if (env.ELEVENLABS_API_KEY) failed += await record('sentence', sentences, eleven, 2);
  else console.log(`sentence: skipped, no ELEVENLABS_API_KEY (put it in ${envFile})`);
}

if (prune) {
  const keep = new Set([...words.map((t) => audioPath('word', t)), ...sentences.map((t) => audioPath('sentence', t))]);
  for (const kind of ['word', 'sentence']) {
    const dir = resolve(app, 'assets/audio', kind);
    for (const f of existsSync(dir) ? readdirSync(dir) : []) {
      if (!keep.has(`assets/audio/${kind}/${f}`)) { unlinkSync(resolve(dir, f)); console.log(`pruned ${kind}/${f}`); }
    }
  }
}

buildStarterDecks();
process.exit(failed ? 1 : 0);
