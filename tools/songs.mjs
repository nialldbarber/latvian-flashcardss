#!/usr/bin/env node
import { readdir, readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSong } from './song.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
async function packs(dir) {
  const files = await readdir(dir,{withFileTypes:true}).catch(e => {if(e.code === 'ENOENT') return []; throw e;});
  const result = [];
  for (const f of files) {
    if (f.isDirectory()) result.push(...await packs(join(dir,f.name)));
    else if (f.name === 'song.json') result.push(join(dir,f.name));
  }
  return result;
}
const songs = [], ids = new Set();
for (const path of await packs(join(root,'songs'))) {
  const song = validateSong(JSON.parse(await readFile(path,'utf8')));
  if (!/^[a-zA-Z0-9_-]+$/.test(song.id) || ids.has(song.id)) throw new Error('Invalid or duplicate song id');
  ids.add(song.id);
  const dest = join(root,'app','assets','songs',song.id);
  await mkdir(dest,{recursive:true});
  await copyFile(join(dirname(path),'audio.m4a'),join(dest,'audio.m4a'));
  songs.push({id:song.id,title:song.title,artist:song.artist ?? '',album:song.album ?? '',year:song.year ?? 0,
    audio:`assets/songs/${song.id}/audio.m4a`,lines:song.lines.map(l => ({
      id:l.id,start:l.start,end:l.end,lv:l.lv,en:l.en,literal:l.literal,note:l.note,
      words:l.words.map((w,i) => ({
        id:w.id ?? `word-${i+1}`,surface:w.surface,start:w.start,end:w.end,lemma:w.lemma,gloss:w.gloss,grammar:w.grammar,cardId:w.cardId ?? '',
      })),
    }))});
}
await writeFile(join(root,'app','songs.json'),JSON.stringify(songs,null,2)+'\n');
console.log(`Bundled ${songs.length} songs for offline use.`);
