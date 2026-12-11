import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromWhisper, validateSong, alignLyrics, applyTranslations } from './song.mjs';
test('Whisper words keep their timestamps', () => {
  const lines = fromWhisper({segments:[{start:1,end:3,text:' Mana māja',words:[{word:' Mana',start:1,end:2},{word:' māja',start:2,end:3}]}]});
  assert.equal(lines[0].words[1].surface,'māja');
  assert.equal(lines[0].words[1].start,2);
  assert.equal(validateSong({id:'test',title:'Test',lines}).lines.length,1);
});
test('reject invalid timing and duplicate line identities', () => {
  const line = {id:'1',start:1,end:3,lv:'Sveiki',words:[]};
  assert.throws(() => validateSong({id:'test',title:'Test',lines:[line,line]}));
  assert.throws(() => validateSong({id:'test',title:'Test',lines:[{...line,end:0}]}));
  assert.throws(() => validateSong({id:'test',title:'Test',lines:[{...line,words:[{surface:'Sveiki',start:0,end:5}]}]}));
});
test('supplied translations are final: one English line per lyric line, or an error', () => {
  const song = {id: 's', title: 'T', lines: [
    {id: 'a', start: 0, end: 2, lv: 'Sveiki', en: '', words: []},
    {id: 'b', start: 2, end: 4, lv: 'Uz redzēšanos', en: '', words: []},
  ]};
  const done = applyTranslations(song, 'Hello\n\nSee you later\n');
  assert.deepEqual(done.lines.map(l => l.en), ['Hello', 'See you later']);
  assert.equal(done.lines[1].glossedText, 'Uz redzēšanos');
  assert.throws(() => applyTranslations(song, 'Hello'), /1 lines but the lyrics have 2/);
});
test('supplied lyrics keep their own text and take timing from misheard Whisper words', () => {
  const transcript = {segments: [{start: 1, end: 6, words: [
    {word: ' Kalnijam', start: 1, end: 2}, {word: ' pārīk,', start: 2, end: 3}, {word: ' sīti', start: 3, end: 4},
    {word: ' kalnī', start: 4, end: 5}, {word: ' būs', start: 5, end: 6}, {word: ' Paldies!', start: 9, end: 10}]}]};
  const lines = alignLyrics(transcript, 'Kalniem pāri citi kalni būs\n\nAr vieglu soli\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[0].lv, 'Kalniem pāri citi kalni būs');
  assert.equal(lines[0].timingSure, true);
  assert.deepEqual([lines[0].start, lines[0].end], [1, 6]);
  assert.equal(lines[0].words[1].start, 2);
  assert.equal(lines[1].timingSure, false);
  assert.ok(lines[1].start >= lines[0].start);
  assert.equal(validateSong({id: 't', title: 'T', lines}).lines.length, 2);
});
