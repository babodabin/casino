// 저장 형식의 버전 · 옮기기(migrate) · 깨진 저장 되찾기 (2026-11-28, 출시 전 점검 ★저장버전)
//
// 저장소에는 칸마다 글자가 하나씩 들어 있습니다(`world-casino.coins` 같은 것).
// 1. **버전**: `world-casino.save-version`에 지금 형식 번호를 적습니다. 없으면 1(이 장치를 넣기 전)입니다.
// 2. **옮기기**: 앱이 열릴 때 옛 번호면 `migrateSave`가 새 형식으로 바꿉니다. 형식을 바꿀 일이 생기면
//    `SAVE_VERSION`을 올리고 아래 `steps`에 한 단계를 더합니다.
// 3. **직전 본**: 중요한 칸은 새로 쓸 때마다 그 전 값을 `<칸>.prev`에 남깁니다. 칸이 깨져 있으면
//    직전 본으로 되찾습니다. 기껏해야 한 판 전으로 돌아갑니다(빈 기록으로 시작하던 것보다 낫습니다).

export const SAVE_VERSION = 2;
export const SAVE_VERSION_KEY = 'world-casino.save-version';
export const prevKey = (key: string) => `${key}.prev`;

export type Stored = Record<string, string | null>;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const parse = (raw: string | null | undefined): unknown => { if (raw == null) return undefined; try { return JSON.parse(raw); } catch { return undefined; } };

/** 기록 한 줄이 쓸 만한지. 깨진 줄 하나 때문에 기록 전체를 버리지 않으려고 줄마다 봅니다. */
export function isRecordLike(value: unknown): boolean {
  return isObject(value) && typeof value.id === 'string' && typeof value.game === 'string' && typeof value.result === 'string'
    && typeof value.bet === 'number' && Number.isFinite(value.bet) && typeof value.net === 'number' && Number.isFinite(value.net)
    && typeof value.playedAt === 'string' && !Number.isNaN(Date.parse(value.playedAt));
}

/** 칸마다 "쓸 만한 값인가"를 봅니다. 되찾기와 옮기기가 같이 씁니다. */
export const validators: Record<string, (raw: string) => boolean> = {
  'world-casino.coins': (raw) => raw.trim() !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0,
  'world-casino.total-plays': (raw) => raw.trim() !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0,
  'world-casino.records': (raw) => Array.isArray(parse(raw)),
  'world-casino.preferences': (raw) => isObject(parse(raw)),
  'world-casino.favorites': (raw) => { const v = parse(raw); return Array.isArray(v) && v.every((item) => typeof item === 'string'); },
};
export const GUARDED_KEYS = Object.keys(validators);

/**
 * 칸 하나를 읽습니다. 지금 값이 깨졌으면 직전 본을 씁니다.
 * `recovered`가 참이면 직전 본으로 되찾은 것입니다. 둘 다 깨졌거나 없으면 `value`가 null입니다.
 */
export function readGuarded(key: string, stored: Stored): { value: string | null; recovered: boolean } {
  const ok = validators[key] ?? (() => true);
  const now = stored[key];
  if (now != null && ok(now)) return { value: now, recovered: false };
  const prev = stored[prevKey(key)];
  if (prev != null && ok(prev)) return { value: prev, recovered: true };
  return { value: null, recovered: false };
}

/** 형식 옮기기 한 단계. `from` 번호의 저장을 `from + 1`로 바꿉니다. */
const steps: Record<number, (stored: Stored) => Stored> = {
  // 1 → 2: 기록에서 깨진 줄만 빼고 나머지는 살립니다. 전에는 한 줄만 깨져도 기록 전체가 비었습니다.
  1: (stored) => {
    const records = parse(stored['world-casino.records']);
    if (!Array.isArray(records)) return stored;
    const kept = records.filter(isRecordLike);
    return kept.length === records.length ? stored : { ...stored, 'world-casino.records': JSON.stringify(kept) };
  },
};

/**
 * 옛 형식이면 새 형식으로 옮깁니다. 바뀐 칸만 돌려주므로 그것만 저장소에 쓰면 됩니다.
 * 앱보다 **새** 형식(다른 기기에서 새 버전으로 쓴 저장)이면 건드리지 않습니다.
 */
export function migrateSave(stored: Stored): { from: number; to: number; changed: Stored } {
  const raw = Number(stored[SAVE_VERSION_KEY] ?? '1');
  const from = Number.isInteger(raw) && raw >= 1 ? raw : 1;
  if (from >= SAVE_VERSION) return { from, to: from, changed: {} };
  let current = { ...stored };
  for (let version = from; version < SAVE_VERSION; version += 1) current = (steps[version] ?? ((s: Stored) => s))(current);
  const changed: Stored = { [SAVE_VERSION_KEY]: String(SAVE_VERSION) };
  for (const key of Object.keys(current)) if (current[key] !== stored[key]) changed[key] = current[key];
  return { from, to: SAVE_VERSION, changed };
}
