import assert from 'node:assert/strict';
import test from 'node:test';
import { SAVE_VERSION, SAVE_VERSION_KEY, migrateSave, prevKey, readGuarded } from '../src/savedata.ts';

const good = { id: 'a', game: '블랙잭', result: 'win', difficulty: '보통', bet: 500, net: 500, playedAt: '2026-11-01T00:00:00.000Z' };

test('깨진 칸은 직전 본으로 되찾는다', () => {
  const key = 'world-casino.records';
  const stored = { [key]: '{깨짐', [prevKey(key)]: JSON.stringify([good]) };
  assert.deepEqual(readGuarded(key, stored), { value: JSON.stringify([good]), recovered: true });
});

test('멀쩡하면 지금 값을 쓰고, 둘 다 깨지면 없음이다', () => {
  assert.deepEqual(readGuarded('world-casino.coins', { 'world-casino.coins': '1500', [prevKey('world-casino.coins')]: '900' }), { value: '1500', recovered: false });
  assert.deepEqual(readGuarded('world-casino.coins', { 'world-casino.coins': 'abc', [prevKey('world-casino.coins')]: '900' }), { value: '900', recovered: true });
  assert.deepEqual(readGuarded('world-casino.coins', { 'world-casino.coins': '-5' }), { value: null, recovered: false });
  assert.deepEqual(readGuarded('world-casino.favorites', { 'world-casino.favorites': '[1,2]' }), { value: null, recovered: false });
});

test('버전이 없는 옛 저장(1)을 새 형식으로 옮기며 깨진 기록 줄만 뺀다', () => {
  const stored = { 'world-casino.records': JSON.stringify([good, { id: 'x' }, { ...good, id: 'b', playedAt: '날짜아님' }]) };
  const { from, to, changed } = migrateSave(stored);
  assert.equal(from, 1);
  assert.equal(to, SAVE_VERSION);
  assert.equal(changed[SAVE_VERSION_KEY], String(SAVE_VERSION));
  assert.deepEqual(JSON.parse(changed['world-casino.records'] as string), [good]);
});

test('이미 새 형식이거나 더 새 형식이면 건드리지 않는다', () => {
  assert.deepEqual(migrateSave({ [SAVE_VERSION_KEY]: String(SAVE_VERSION) }).changed, {});
  assert.deepEqual(migrateSave({ [SAVE_VERSION_KEY]: String(SAVE_VERSION + 3) }).changed, {});
});

test('멀쩡한 옛 저장은 버전 번호만 붙는다', () => {
  const { changed } = migrateSave({ 'world-casino.records': JSON.stringify([good]), 'world-casino.coins': '100' });
  assert.deepEqual(changed, { [SAVE_VERSION_KEY]: String(SAVE_VERSION) });
});
