// Gemini 사용량 읽기: Antigravity CLI의 `agy usage --json` 답을 해석한다.
//
//   {"command":{"name":"usage","data":{"groups":[{"name":"Gemini Models","buckets":[
//     {"id":"gemini-weekly","window":"weekly","remaining_fraction":0.96,"reset_time":"2026-12-14T12:02:05Z"},
//     {"id":"gemini-5h","window":"5h","remaining_fraction":0.95,"reset_time":"2026-12-07T17:02:05Z"}]}, …]}}}
//
// 남은 몫(remaining_fraction)을 쓴 비율(%)로 바꾼다. 한 번 묻는 데 10초쯤 걸려서 자주 묻지 않고, 받은 값은 세션끼리
// 나눠 쓴다(register.tsx). 아직 안 쓴 창은 reset_time이 1970-01-01이라 리셋 시각을 모르는 것으로 둔다.

import type { Window } from './codex'

export type GeminiSnapshot = {
  /** 받은 시각(ms) */
  at: number
  short?: Window
  week?: Window
}

const GROUP = 'Gemini Models'

/** `agy usage --json`의 표준 출력 → 스냅숏. Gemini 묶음이 없거나 모양이 다르면 undefined */
export function snapshotFromAgy(stdout: string, at: number): GeminiSnapshot | undefined {
  let o: unknown
  try {
    o = JSON.parse(stdout.trim())
  } catch {
    return undefined
  }
  const groups = (o as { command?: { data?: { groups?: unknown } } })?.command?.data?.groups
  if (!Array.isArray(groups)) return undefined
  const group = groups.find(g => (g as { name?: unknown })?.name === GROUP) as { buckets?: unknown } | undefined
  if (!group || !Array.isArray(group.buckets)) return undefined
  const snap: GeminiSnapshot = { at }
  for (const raw of group.buckets) {
    const b = raw as { window?: unknown; remaining_fraction?: unknown; reset_time?: unknown }
    if (typeof b.remaining_fraction !== 'number' || !Number.isFinite(b.remaining_fraction)) continue
    const pct = Math.max(0, Math.min(100, (1 - b.remaining_fraction) * 100))
    const t = typeof b.reset_time === 'string' ? Date.parse(b.reset_time) : NaN
    const resetsAtMs = Number.isFinite(t) && t > 0 ? t : undefined
    if (b.window === '5h') snap.short = { pct, windowMin: 300, resetsAtMs }
    else if (b.window === 'weekly') snap.week = { pct, windowMin: 10080, resetsAtMs }
  }
  return snap.short || snap.week ? snap : undefined
}
