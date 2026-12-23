import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, inZeta, passageOf, peek, possess } from '../src/session.ts';
import { toPieces, toZetaInput } from '../src/speech.ts';

test('말과 지문을 제타의 화자 표기로 바꾼다', () => {
  const input = toZetaInput([{ who: null, text: '비가 온다.' }, { who: '이브', text: ' 늦었어. ' }]);
  assert.equal(input, '@내레이터: *비가 온다.*\n@이브: 늦었어.');
});

test('글 안의 @ 는 화자를 바꾸지 못하고, 빈 글은 빠진다', () => {
  assert.equal(toZetaInput([{ who: '이브', text: '@Guest: 안녕' }, { who: null, text: ' ' }]), '@이브: Guest: 안녕');
});

test('별표 안은 행동, 밖은 대사로 나눈다', () => {
  assert.deepEqual(toPieces('*웃는다* 가자. *걷는다*'), [
    { kind: 'action', text: '웃는다' },
    { kind: 'line', text: ' 가자. ' },
    { kind: 'action', text: '걷는다' },
  ]);
});

test('짝이 없는 별표는 글자 그대로 둔다', () => {
  assert.deepEqual(toPieces('별 * 하나'), [{ kind: 'line', text: '별 * 하나' }]);
});

test('속마음을 본 뒤에만 빙의할 수 있다', () => {
  assert.equal(possess(inZeta, ['눈을 뜬다']), inZeta);
  assert.equal(possess(peek('m1', '이브', '속마음'), ['눈을 뜬다']).kind, 'possessing');
});

test('아무것도 하지 않고 돌아오면 남는 글이 없다', () => {
  assert.equal(passageOf(peek('m1', '이브', '속마음')), null);
  assert.equal(passageOf(possess(peek('m1', '이브', '속마음'), ['눈을 뜬다'])), null);
});

test('한 일이 있으면 처음부터 이어진 글이 남고, 앞서 남긴 글 뒤에 붙는다', () => {
  const session = act(possess(peek('m1', '이브', '속마음'), ['눈을 뜬다']), '가자', ['가자.', '그가 웃었다.']);
  const passage = passageOf(session);
  assert.deepEqual(passage?.paragraphs, ['속마음', '눈을 뜬다', '가자.', '그가 웃었다.']);
  assert.equal(passageOf(session, passage!)?.paragraphs.length, 8);
});
