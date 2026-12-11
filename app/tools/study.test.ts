import { test, expect } from 'bun:test';
import { compareAnswer, canPractice, today, schedule, progressKey, parseCsv, type ProgressFile } from '../app';
const card = {id:'1', ...parseCsv('front,back,example_lv,example_en,note,example_form\nvarēt,can,Kad tas varētu būt?,When could that be?,verb,varētu')[0], sentenceAudio:'assets/example.mp3'};
const deck = {id:'test',title:'Test',cards:[card]};
test('sentence cards unlock only after the word graduates, then progress independently', () => {
  const p: ProgressFile = {};
  expect(today(deck,p,0,10,10,'cloze').next).toBeUndefined();
  p['test:1'] = schedule(undefined,'easy',0,10);
  expect(today(deck,p,0,10,10,'cloze').next?.card.id).toBe('1');
  p[progressKey('test','1','cloze')] = schedule(undefined,'again',0,10);
  expect(p['test:1'].state).toBe('review');
  p['test:1'] = schedule(p['test:1'],'again',0,10);
  expect(today(deck,p,60000,10,0,'cloze').next?.card.id).toBe('1');
});
test('practice requires a valid word boundary or real recording', () => {
  expect(canPractice(card,'cloze')).toBe(true);
  expect(canPractice({...card, exampleStart: 1},'cloze')).toBe(false);
  expect(canPractice({...card, exampleForm: ''},'cloze')).toBe(false);
  expect(canPractice({...card, sentenceAudio: ''},'listening')).toBe(false);
});
test('answer comparison keeps accents significant, normalizes Unicode and aligns omissions', () => {
  expect(compareAnswer('  MA\u0304JA\u0304  ','mājā').correct).toBe(true);
  expect(compareAnswer('maja','māja').correct).toBe(false);
  const result = compareAnswer('vartu','varētu');
  expect(result.letters.filter(l => !l.correct)).toEqual([{id:'3-4',typed:'·',expected:'ē',correct:false}]);
  expect(compareAnswer('','ir').letters.length).toBe(2);
});
