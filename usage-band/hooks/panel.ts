// 데스크톱 앱용 사용량 패널: 회색 띠 안에 공급자마다 한 줄씩 그린 SVG 한 장.
//
//   ■ Claude  컨텍스트 │ ⬚ 5시간 30%      │ ⬚ 주간 61%       │ ⬚ Fable 주간 91%
//                 19% │   ↻ 2시간 13분   │   ↻ 3일 22시간   │   ↻ 3일 22시간
//   ──────────────────┼──────────────────┼──────────────────┼──────────────────
//   ■ Codex    39분 전 │                  │ ⬚ 주간 0%        │
//                     │                  │   ↻ 7일          │
//
// ⬚는 둥근 정사각형 게이지: 위쪽 가운데에서 시계 방향으로 20칸이 LED처럼 찬다. 가운데 바늘은 계기판 침처럼
// "지금까지 흐른 시간"(5시간 창은 5시간, 주간은 7일 기준)을 가리킨다. 찬 칸이 바늘보다 앞서면 빨리 쓰는 중이다.
// 색으로 나누는 것:
//   · 누구 한도인지: 이름 앞 네모와 게이지(Claude 클레이, Codex 코발트)
//   · 얼마나 썼는지: 60% 이상 주황, 80% 이상 빨강(퍼센트와 게이지 모두)
// 열은 줄끼리 같은 창을 위아래로 맞추고(Codex에 5시간 창이 없으면 그 자리는 비운다), 어느 줄도 수치가 없는 열은 뺀다.
//
// 글꼴은 Neo둥근모(도트). 앱은 이 SVG를 그림으로 그리는데 그림 SVG에는 글꼴(@font-face)을 넣을 수 없어서, 글자를
// 윤곽 경로(neodgm-glyphs.ts, tools/make_glyphs.py)로 그린다. 그래서 어느 PC에서나 같은 모양이고 너비도 정확히 잰다.
// 경로가 없는 글자만 시스템 글꼴로 대신 그린다. 데스크톱 앱의 회색 띠는 화면 배율 200%에서 안쪽이 약 745px이다.

import { pctText, untilText, type BandRow, type Meter } from './format'
import { ASCENT, DESCENT, EM, GLYPHS } from './neodgm-glyphs'

const FALLBACK_FONT = `'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif`
const ROW_H = 36
const PAD_X = 10
const G = 26 // 게이지 한 변
const G_W = 4 // 게이지 칸 두께
const G_R = 7 // 게이지 모서리 반지름(칸 가운데 선 기준)
const G_SEGS = 20
const DOT = 8
const COLS = 3
export const WIDTH = 740

/** 글자 크기(px): 이름은 도트 하나가 1px인 16, 나머지는 12 */
const SIZE = { name: 16, lab: 12 } as const
type Kind = keyof typeof SIZE

/** 누구 한도인지: 게이지·네모 색 클래스 */
const PROVIDER: Record<string, string> = { Claude: 'cl', Codex: 'cx' }

/** 얼마나 썼는지: 퍼센트·게이지 색 클래스(낮으면 공급자 색) */
const levelOf = (pct: number) => (pct >= 80 ? 'hi' : pct >= 60 ? 'warn' : '')

const HOUR = 3_600_000
const windowOf = (m: Meter) => (m.label === '5시간' ? 5 * HOUR : 7 * 24 * HOUR)

/** 이름표: 5시간 · 주간 · Fable 주간(모델별 주간) */
export function labelOf(m: Meter): string {
  return m.label === '5시간' || m.label === '주간' ? m.label : `${m.label} 주간`
}

/** 한 글자 폭(em): 경로가 있으면 그 폭, 없으면 ASCII 0.5em, 그 밖 1em(시스템 글꼴 어림) */
const advanceOf = (ch: string) => {
  const g = GLYPHS[ch]
  return g ? g[0] / EM : (ch.codePointAt(0) ?? 0) < 0x80 ? 0.5 : 1
}

/** 글자 너비(px) */
export function textWidth(s: string, kind: Kind = 'lab'): number {
  let w = 0
  for (const ch of s) w += advanceOf(ch)
  return Math.ceil(w * SIZE[kind])
}

const glyphId = (ch: string) => `g${(ch.codePointAt(0) ?? 0).toString(16)}`
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const f = (n: number) => +n.toFixed(2)

/** 글자 줄 하나를 경로로: (x, y)는 줄의 왼쪽(end면 오른쪽) 끝과 세로 가운데. 쓴 글자는 used에 모은다 */
function glyphRun(used: Set<string>, kind: Kind, x: number, y: number, s: string, cls: string, end: boolean): string {
  const k = SIZE[kind] / EM
  const left = end ? x - textWidth(s, kind) : x
  // 세로 가운데 → 기준선: 글꼴 높이(ascent+descent)의 가운데가 기준선 위 (ascent-descent)/2
  const base = y + ((ASCENT - DESCENT) / 2) * k
  let pen = 0
  const kids: string[] = []
  for (const ch of s) {
    const g = GLYPHS[ch]
    if (g) {
      if (g[1]) {
        used.add(ch)
        kids.push(`<use href="#${glyphId(ch)}" x="${f(pen)}"/>`)
      }
    } else if (ch.trim()) {
      kids.push(`<text x="${f(pen)}" y="0" font-size="${EM}">${esc(ch)}</text>`)
    }
    pen += advanceOf(ch) * EM
  }
  // aria-label: 경로로 그린 글자를 그대로 남겨 둔다(읽기 도구·시험이 찾는다)
  return `<g aria-label="${esc(s).replace(/"/g, '&quot;')}" class="${cls}" transform="translate(${f(left)} ${f(base)}) scale(${f(k)})">${kids.join('')}</g>`
}

/** 다시 차는 때 아이콘(↻): 도트로 찍은 8px 화살표, 왼쪽 끝이 x */
const resetIcon = (x: number, y: number) =>
  `<path class="icoF" transform="translate(${f(x)} ${f(y - 4)})" d="M2 0h3v1h-3zM6 0h1v1h-1zM1 1h1v1h-1zM5 1h2v1h-2zM0 2h1v1h-1zM4 2h3v1h-3zM0 3h1v1h-1zM0 4h1v1h-1zM7 4h1v1h-1zM0 5h1v1h-1zM7 5h1v1h-1zM1 6h1v1h-1zM6 6h1v1h-1zM2 7h4v1h-4z"/>`

/** 지금까지 흐른 시간(창 길이에 대한 %). 리셋 시각을 모르면 undefined */
export function elapsedPct(m: Meter, now: number): number | undefined {
  if (m.resetsAtMs === undefined || m.resetsAtMs <= now) return undefined
  return Math.max(0, Math.min(100, (1 - (m.resetsAtMs - now) / windowOf(m)) * 100))
}

/** 둥근 정사각형(왼쪽 위 x0·y0, 한 변 s, 모서리 r)의 가운데 선 경로: 위쪽 가운데에서 시계 방향 */
const squarePath = (x0: number, y0: number, s: number, r: number) =>
  `M${f(x0 + s / 2)} ${f(y0)}H${f(x0 + s - r)}A${r} ${r} 0 0 1 ${f(x0 + s)} ${f(y0 + r)}V${f(y0 + s - r)}` +
  `A${r} ${r} 0 0 1 ${f(x0 + s - r)} ${f(y0 + s)}H${f(x0 + r)}A${r} ${r} 0 0 1 ${f(x0)} ${f(y0 + s - r)}V${f(y0 + r)}` +
  `A${r} ${r} 0 0 1 ${f(x0 + r)} ${f(y0)}Z`

/** 같은 둥근 정사각형 위의 점: t(0..1)는 위쪽 가운데에서 시계 방향으로 간 길이의 몫 */
function pointOn(t: number, x0: number, y0: number, s: number, r: number): [number, number] {
  const a = s - 2 * r
  const q = (Math.PI / 2) * r
  const arc = (cx: number, cy: number, from: number) => (u: number): [number, number] => [cx + r * Math.cos(from + u / r), cy + r * Math.sin(from + u / r)]
  const parts: [number, (u: number) => [number, number]][] = [
    [a / 2, u => [x0 + s / 2 + u, y0]],
    [q, arc(x0 + s - r, y0 + r, -Math.PI / 2)],
    [a, u => [x0 + s, y0 + r + u]],
    [q, arc(x0 + s - r, y0 + s - r, 0)],
    [a, u => [x0 + s - r - u, y0 + s]],
    [q, arc(x0 + r, y0 + s - r, Math.PI / 2)],
    [a, u => [x0, y0 + s - r - u]],
    [q, arc(x0 + r, y0 + r, Math.PI)],
    [a / 2, u => [x0 + r + u, y0]],
  ]
  let left = (4 * a + 4 * q) * Math.max(0, Math.min(1, t))
  for (const [len, at] of parts) {
    if (left <= len) return at(left)
    left -= len
  }
  return [x0 + s / 2, y0]
}

/** 게이지 하나: (x, y)는 왼쪽 위. 칸 20개가 시계 방향으로 차고, 바늘이 흐른 시간을 가리킨다 */
function gauge(x: number, y: number, pct: number | undefined, elapsed: number | undefined, color: string): string {
  const i = G_W / 2
  const s = G - G_W
  const d = squarePath(x + i, y + i, s, G_R)
  const seg = 100 / G_SEGS
  const gap = 1.8
  const dash = `${f(seg - gap)} ${gap}`
  const out = [`<path d="${d}" pathLength="100" fill="none" class="trk" stroke-width="${G_W}" stroke-dasharray="${dash}" stroke-dashoffset="${-gap / 2}"/>`]
  const lit = pct === undefined || pct <= 0 ? 0 : Math.max(1, Math.round((Math.min(100, pct) / 100) * G_SEGS))
  if (lit > 0)
    out.push(
      `<path d="${d}" pathLength="100" fill="none" class="s${color}" stroke-width="${G_W}" stroke-dasharray="${Array(lit).fill(dash).join(' ')} 0 100" stroke-dashoffset="${-gap / 2}"/>`,
    )
  if (elapsed !== undefined) {
    // 바늘: 가운데 축에서 칸 안쪽 가장자리까지, 끝이 가늘어지는 침
    const cx = x + G / 2
    const cy = y + G / 2
    const [px, py] = pointOn(elapsed / 100, x + i, y + i, s, G_R)
    const len = Math.hypot(px - cx, py - cy)
    const ux = (px - cx) / len
    const uy = (py - cy) / len
    const reach = len - G_W / 2 + 1 // 칸에 살짝 닿게
    const tip: [number, number] = [cx + ux * reach, cy + uy * reach]
    const tail: [number, number] = [cx - ux * 2.5, cy - uy * 2.5]
    const w0 = 1.4 // 축 쪽 반폭
    out.push(
      `<path class="nd" d="M${f(tail[0] - uy * w0)} ${f(tail[1] + ux * w0)}L${f(tip[0])} ${f(tip[1])}L${f(tail[0] + uy * w0)} ${f(tail[1] - ux * w0)}Z"/>`,
      `<circle class="nd" cx="${f(cx)}" cy="${f(cy)}" r="2.2"/>`,
    )
  }
  return out.join('')
}

export function panelSvg(rows: BandRow[], now: number, width = WIDTH): { svg: string; width: number; height: number } {
  // 이름 오른쪽 작은 두 줄: 메모(옛 기록·못 받는 까닭)가 있으면 그것을 " · "에서 나눠, 없으면 컨텍스트. 메모는 뭔가
  // 어긋났을 때만 생기므로 그때는 컨텍스트보다 먼저 보여야 한다
  const subOf = (r: BandRow): [string, string, string] => {
    if (r.note) {
      const [a = '', ...rest] = r.note.replace(/ 기록(?= ·|$)/, '').split(' · ')
      return [a, rest.join(' · '), 'mut']
    }
    return r.tail ? ['컨텍스트', pctText(r.tail.pct), levelOf(r.tail.pct) || 'ink'] : ['', '', 'mut']
  }
  const textX = DOT + 7
  const nameW = Math.max(
    120,
    ...rows.map(r => {
      const [a, b] = subOf(r)
      return textX + textWidth(r.name, 'name') + 12 + Math.max(textWidth(a), textWidth(b)) + PAD_X
    }),
  )

  // 열 자리: 빈칸(undefined)도 자리를 지켜 줄끼리 같은 창이 위아래로 맞게 하고, 어느 줄도 수치가 없는 열은 뺀다
  const n = Math.max(0, ...rows.map(r => r.meters.length))
  const shown = Array.from({ length: n }, (_, c) => c)
    .filter(c => rows.some(r => r.meters[c]?.pct !== undefined))
    .slice(0, COLS)
  const cellW = Math.floor((width - nameW) / Math.max(1, shown.length)) // 보이는 열끼리 너비를 나눈다
  const height = Math.max(1, rows.length) * ROW_H

  const parts: string[] = []
  const used = new Set<string>() // 그린 글자: 경로를 <defs>에 한 번씩만 둔다
  /** 글자 줄: cls의 첫 낱말(name·lab)이 크기 */
  const text = (x: number, y: number, s: string, cls: string, end = false) =>
    parts.push(glyphRun(used, cls.split(' ')[0] as Kind, x, y, s, cls, end))

  // 열 사이·줄 사이 가는 선
  shown.forEach((_, i) => parts.push(`<path class="ln" fill="none" d="M${nameW + i * cellW + 0.5} 5V${height - 5}"/>`))
  for (let k = 1; k < rows.length; k++) parts.push(`<path class="ln" fill="none" d="M0 ${k * ROW_H + 0.5}H${nameW + shown.length * cellW}"/>`)

  rows.forEach((r, ri) => {
    const cy = ri * ROW_H + ROW_H / 2
    const prov = PROVIDER[r.name] ?? 'cl'
    const top = cy - 7
    const bot = cy + 7

    // 이름과 오른쪽 작은 두 줄(메모가 있으면 메모, 아니면 컨텍스트)
    parts.push(`<rect x="1" y="${cy - DOT / 2}" width="${DOT}" height="${DOT}" class="${prov}"/>`)
    text(textX, cy, r.name, 'name ink')
    const [a, b, bCls] = subOf(r)
    const subX = nameW - PAD_X
    if (a && b) {
      text(subX, top, a, 'lab mut', true)
      text(subX, bot, b, `lab ${bCls}`, true)
    } else if (a) text(subX, cy, a, 'lab mut', true)

    shown.forEach((c, i) => {
      const m = r.meters[c]
      if (!m) return // 이 줄에는 없는 창: 자리만 비워 둔다
      const x0 = nameW + i * cellW + PAD_X
      const level = m.pct === undefined ? '' : levelOf(m.pct)
      parts.push(gauge(x0, cy - G / 2, m.pct, elapsedPct(m, now), level || prov))
      // 윗줄: 어느 창인지 · 퍼센트, 아랫줄: 다시 차는 때까지
      const tx = x0 + G + 9
      const label = labelOf(m)
      text(tx, top, label, 'lab mut')
      const pct = m.pct === undefined ? '—' : pctText(m.pct)
      text(tx + textWidth(label) + 6, top, pct, `lab ${m.pct === undefined ? 'faint' : level || 'ink'}`)
      if (m.pct !== undefined && m.resetsAtMs !== undefined && m.resetsAtMs > now) {
        parts.push(resetIcon(tx, bot))
        text(tx + 12.5, bot, untilText(m.resetsAtMs - now), 'lab mut')
      }
    })
  })
  const total = nameW + Math.max(1, shown.length) * cellW

  const style =
    `text{font-family:${FALLBACK_FONT}}` +
    `.ink{fill:#2b2420}.mut,.icoF{fill:#7a7066}.faint{fill:#a8a096}.cl{fill:#d0643c}.cx{fill:#3a68c8}.warn{fill:#c8800c}.hi{fill:#cc3f33}` +
    `.trk{stroke:#2b2420;stroke-opacity:.13}.scl{stroke:#d0643c}.scx{stroke:#3a68c8}.swarn{stroke:#c8800c}.shi{stroke:#cc3f33}` +
    `.nd{fill:#1a1410}.ln{stroke:#2b2420;stroke-opacity:.12;stroke-width:1}` +
    `@media (prefers-color-scheme:dark){.ink{fill:#f3ead8}.mut,.icoF{fill:#a89f8e}.faint{fill:#76705f}` +
    `.cl{fill:#e8875f}.cx{fill:#6fa3f0}.warn{fill:#f0b040}.hi{fill:#f07060}` +
    `.trk{stroke:#f3ead8;stroke-opacity:.14}.scl{stroke:#e8875f}.scx{stroke:#6fa3f0}.swarn{stroke:#f0b040}.shi{stroke:#f07060}` +
    `.nd{fill:#fff6e6}.ln{stroke:#f3ead8}}`
  const defs = [...used].map(ch => `<path id="${glyphId(ch)}" d="${GLYPHS[ch]?.[1]}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${height}" viewBox="0 0 ${total} ${height}"><style>${style}</style><defs>${defs}</defs>${parts.join('')}</svg>`
  return { svg, width: total, height }
}
