// 데스크톱 앱용 사용량 패널: 회색 띠 안에 한도마다 타일 하나씩 가로로 늘어놓은 SVG 한 장.
//
//   ┌──────┐ Claude 주간    │ ┌──────┐ Claude Fable   │ ┌──────┐ Codex 주간     │ ┌──────┐ Gemini 주간
//   │  ╲   │ 61%            │ │  ╲   │ 91%            │ │ │    │ 0%             │ │  /   │ 4%
//   │   ●  │ ↻ 3일 22시간   │ │   ●  │ ↻ 3일 22시간   │ │ ●    │ ↻ 7일          │ │ ●    │ ↻ 6일 23시간
//   └──────┘ +17 빠름   19% │ └──────┘ +47 빠름       │ └──────┘ 39분 전 기록   │ └──────┘ 5시간 46%
//
// 게이지는 둥근 정사각형: 위쪽 가운데에서 시계 방향으로 칸이 LED처럼 찬다. 가운데 바늘은 계기판 침처럼 "지금까지
// 흐른 시간"(5시간 창은 5시간, 주간은 7일 기준)을 가리킨다. 찬 칸이 바늘보다 앞서면 빨리 쓰는 중이다.
// 오른쪽 네 줄: 누구의 어느 한도인지 · 퍼센트 · 다시 차는 때까지 · 페이스(쓴 양 - 흐른 시간). 메모(옛 기록·못 받는
// 까닭)가 있으면 페이스 자리에 쓴다. 메모는 뭔가 어긋났을 때만 생기므로 먼저 보여야 한다.
// 색으로 나누는 것:
//   · 누구 한도인지: 이름(Claude 클레이, Codex 코발트, Gemini 보라)과 게이지
//   · 얼마나 썼는지: 60% 이상 주황, 80% 이상 빨강(퍼센트와 게이지 모두)
//   · 페이스: 5 넘게 앞서면 주황, 5 넘게 뒤지면 초록
// 수치가 없는 한도(Codex에 5시간 창이 없을 때 등)는 타일을 만들지 않는다. Gemini는 타일 하나로 묶어 주간을
// 게이지로 보이고 5시간은 넷째 줄에 쓴다. 컨텍스트(이 대화가 쓴 몫)는 Claude 것이라 Claude 주간 타일 넷째 줄
// 오른쪽 끝에 퍼센트로만 붙인다.
//
// 글꼴은 Neo둥근모(도트). 앱은 이 SVG를 그림으로 그리는데 그림 SVG에는 글꼴(@font-face)을 넣을 수 없어서, 글자를
// 윤곽 경로(neodgm-glyphs.ts, tools/make_glyphs.py)로 그린다. 그래서 어느 PC에서나 같은 모양이고 너비도 정확히 잰다.
// 경로가 없는 글자만 시스템 글꼴로 대신 그린다. 데스크톱 앱의 회색 띠는 화면 배율 200%에서 안쪽이 약 745px이다.

import { pctText, untilText, type BandRow, type Meter } from './format'
import { ASCENT, DESCENT, EM, GLYPHS } from './neodgm-glyphs'

const FALLBACK_FONT = `'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif`
export const HEIGHT = 72
const PAD_X = 7
const GAP = 8 // 게이지와 글자 사이
const G_MAX = 60 // 게이지 한 변(타일이 좁으면 준다)
const G_SEGS = 24
export const WIDTH = 740

/** 글자 크기(px): 퍼센트는 도트 하나가 1px인 16, 나머지는 12 */
const SIZE = { big: 16, lab: 12 } as const
type Kind = keyof typeof SIZE

/** 누구 한도인지: 게이지·이름 색 클래스 */
const PROVIDER: Record<string, string> = { Claude: 'cl', Codex: 'cx', Gemini: 'gm' }

/** 얼마나 썼는지: 퍼센트·게이지 색 클래스(낮으면 공급자 색) */
const levelOf = (pct: number) => (pct >= 80 ? 'hi' : pct >= 60 ? 'warn' : '')

const HOUR = 3_600_000
const windowOf = (m: Meter) => (m.label === '5시간' ? 5 * HOUR : 7 * 24 * HOUR)

/** 타일 이름의 뒷부분: 5시간 · 주간 · Fable(모델별 주간) */
export const labelOf = (m: Meter): string => m.label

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

/** 너비 안에 들도록 뒤를 자르고 …를 붙인다 */
function fit(s: string, max: number, kind: Kind = 'lab'): string {
  if (textWidth(s, kind) <= max) return s
  const chars = [...s]
  while (chars.length > 1 && textWidth(chars.join('') + '…', kind) > max) chars.pop()
  return chars.join('').trimEnd() + '…'
}

const glyphId = (ch: string) => `g${(ch.codePointAt(0) ?? 0).toString(16)}`
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const f = (n: number) => +n.toFixed(2)

/** 글자 줄 하나를 경로로: (x, y)는 줄의 왼쪽 끝과 세로 가운데. 쓴 글자는 used에 모은다 */
function glyphRun(used: Set<string>, kind: Kind, x: number, y: number, s: string, cls: string): string {
  const k = SIZE[kind] / EM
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
  return `<g aria-label="${esc(s).replace(/"/g, '&quot;')}" class="${cls}" transform="translate(${f(x)} ${f(base)}) scale(${f(k)})">${kids.join('')}</g>`
}

/** 다시 차는 때 아이콘(↻): 도트로 찍은 8px 화살표, 왼쪽 끝이 x */
const resetIcon = (x: number, y: number) =>
  `<path class="icoF" transform="translate(${f(x)} ${f(y - 4)})" d="M2 0h3v1h-3zM6 0h1v1h-1zM1 1h1v1h-1zM5 1h2v1h-2zM0 2h1v1h-1zM4 2h3v1h-3zM0 3h1v1h-1zM0 4h1v1h-1zM7 4h1v1h-1zM0 5h1v1h-1zM7 5h1v1h-1zM1 6h1v1h-1zM6 6h1v1h-1zM2 7h4v1h-4z"/>`

/** 지금까지 흐른 시간(창 길이에 대한 %). 리셋 시각을 모르면 undefined */
export function elapsedPct(m: Meter, now: number): number | undefined {
  if (m.resetsAtMs === undefined || m.resetsAtMs <= now) return undefined
  return Math.max(0, Math.min(100, (1 - (m.resetsAtMs - now) / windowOf(m)) * 100))
}

/** 페이스: 쓴 양 - 흐른 시간. 5 넘게 앞서면 "+N 빠름"(주황), 5 넘게 뒤지면 "-N 여유"(초록), 그 안이면 "적정" */
export function paceOf(m: Meter, now: number): { delta: number; text: string; cls: string } | undefined {
  const e = elapsedPct(m, now)
  if (m.pct === undefined || e === undefined) return undefined
  const delta = Math.round(m.pct - e)
  if (delta > 5) return { delta, text: `+${delta} 빠름`, cls: 'warn' }
  if (delta < -5) return { delta, text: `${delta} 여유`, cls: 'ok' }
  return { delta, text: '적정', cls: 'mut' }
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

/** 게이지 하나: (x, y)는 왼쪽 위, g는 한 변. 칸이 시계 방향으로 차고, 바늘이 흐른 시간을 가리킨다 */
function gauge(x: number, y: number, g: number, pct: number | undefined, elapsed: number | undefined, color: string): string {
  const w = Math.max(4, Math.round(g / 10)) // 칸 두께
  const r = Math.round(g * 0.24) // 모서리(칸 가운데 선 기준)
  const i = w / 2
  const s = g - w
  const d = squarePath(x + i, y + i, s, r)
  const seg = 100 / G_SEGS
  const gap = 1.4
  const dash = `${f(seg - gap)} ${gap}`
  const out = [`<path d="${d}" pathLength="100" fill="none" class="trk" stroke-width="${w}" stroke-dasharray="${dash}" stroke-dashoffset="${-gap / 2}"/>`]
  const lit = pct === undefined || pct <= 0 ? 0 : Math.max(1, Math.round((Math.min(100, pct) / 100) * G_SEGS))
  if (lit > 0)
    out.push(
      `<path d="${d}" pathLength="100" fill="none" class="s${color}" stroke-width="${w}" stroke-dasharray="${Array(lit).fill(dash).join(' ')} 0 100" stroke-dashoffset="${-gap / 2}"/>`,
    )
  // 눈금: 12·3·6·9시 자리에 칸 안쪽에서 가운데로 짧은 선
  const cx = x + g / 2
  const cy = y + g / 2
  for (const t of [0, 0.25, 0.5, 0.75]) {
    const [px, py] = pointOn(t, x + i, y + i, s, r)
    const ux = (px - cx) / Math.hypot(px - cx, py - cy)
    const uy = (py - cy) / Math.hypot(px - cx, py - cy)
    const from = Math.hypot(px - cx, py - cy) - w / 2 - 2
    const to = from - Math.max(2.5, Math.round(g * 0.06))
    out.push(`<path class="tick" fill="none" stroke-width="${g >= 48 ? 1.5 : 1.2}" d="M${f(cx + ux * from)} ${f(cy + uy * from)}L${f(cx + ux * to)} ${f(cy + uy * to)}"/>`)
  }
  if (elapsed !== undefined) {
    // 바늘: 가운데 축에서 칸 안쪽 가장자리까지, 끝이 가늘어지는 침
    const [px, py] = pointOn(elapsed / 100, x + i, y + i, s, r)
    const len = Math.hypot(px - cx, py - cy)
    const ux = (px - cx) / len
    const uy = (py - cy) / len
    const reach = len - w / 2 + 1 // 칸에 살짝 닿게
    const tip: [number, number] = [cx + ux * reach, cy + uy * reach]
    const tail: [number, number] = [cx - ux * (g * 0.1), cy - uy * (g * 0.1)]
    const w0 = Math.max(1.4, g * 0.045) // 축 쪽 반폭
    out.push(
      `<path class="nd" d="M${f(tail[0] - uy * w0)} ${f(tail[1] + ux * w0)}L${f(tip[0])} ${f(tip[1])}L${f(tail[0] + uy * w0)} ${f(tail[1] - ux * w0)}Z"/>`,
      `<circle class="nd" cx="${f(cx)}" cy="${f(cy)}" r="${f(g * 0.07)}"/>`,
    )
  }
  return out.join('')
}

/** 타일 하나: 누구의 어느 한도인지와 그 수치 */
type Tile = { who: string; what: string; prov: string; pct?: number; meter?: Meter; note?: string; other?: { label: string; pct: number }; ctx?: number }

/** 줄을 타일로: 수치가 있는 한도마다 하나(single 줄은 하나로 묶어서). 수치가 하나도 없는 줄은 메모를 보일 타일 하나 */
export function tilesOf(rows: BandRow[]): Tile[] {
  const tiles: Tile[] = []
  for (const r of rows) {
    const prov = PROVIDER[r.name] ?? 'cl'
    const shown = r.meters.filter((m): m is Meter & { pct: number } => m?.pct !== undefined)
    let mine: Tile[]
    // single 줄: 주간(없으면 첫 창)을 게이지로, 나머지는 "5시간 46%"처럼 넷째 줄에
    const main = shown.find(m => m.label === '주간') ?? shown[0]
    if (r.single && main && shown.length > 1) {
      const rest = shown.find(m => m !== main)
      mine = [{ who: r.name, what: labelOf(main), prov, pct: main.pct, meter: main, other: rest && { label: rest.label, pct: rest.pct } }]
    } else {
      mine = shown.map(m => ({ who: r.name, what: labelOf(m), prov, pct: m.pct, meter: m }))
    }
    if (r.note) {
      const note = r.note.replace(/ 기록(?= ·|$)/, '')
      // 메모가 어느 한도 이름으로 시작하면(예: "Fable 16분 전 · API 429") 그 타일에, 아니면 첫 타일에 붙인다
      const owner = mine.find(t => note.startsWith(`${t.what} `)) ?? mine[0]
      if (owner) owner.note = owner.meter && note.startsWith(`${owner.what} `) ? note.slice(owner.what.length + 1) : note
      else mine.push({ who: r.name, what: r.meters.find(m => m)?.label ?? '주간', prov, note })
    }
    // 컨텍스트: 그 줄의 주간 타일(없으면 첫 타일)에 붙인다
    const ctxOwner = mine.find(t => t.what === '주간' && t.meter) ?? mine[0]
    if (r.tail && ctxOwner) ctxOwner.ctx = r.tail.pct
    tiles.push(...mine)
  }
  return tiles
}

export function panelSvg(rows: BandRow[], now: number, width = WIDTH): { svg: string; width: number; height: number } {
  const tiles = tilesOf(rows)
  const tileW = Math.floor(width / Math.max(1, tiles.length))
  // 게이지는 크게, 다만 오른쪽 글자 자리(80px, "Claude 5시간"·"↻ 2시간 13분"이 드는 너비)는 남긴다
  const g = Math.max(36, Math.min(G_MAX, HEIGHT - 12, tileW - 2 * PAD_X - GAP - 80))
  const parts: string[] = []
  const used = new Set<string>() // 그린 글자: 경로를 <defs>에 한 번씩만 둔다
  /** 글자 줄: cls의 첫 낱말(big·lab)이 크기 */
  const text = (x: number, y: number, s: string, cls: string) => parts.push(glyphRun(used, cls.split(' ')[0] as Kind, x, y, s, cls))

  tiles.forEach((t, i) => {
    const x0 = i * tileW
    if (i > 0) parts.push(`<path class="ln" fill="none" d="M${x0 + 0.5} 6V${HEIGHT - 6}"/>`)
    const gx = x0 + PAD_X
    const gy = (HEIGHT - g) / 2
    const level = t.pct === undefined ? '' : levelOf(t.pct)
    const elapsed = t.meter ? elapsedPct(t.meter, now) : undefined
    parts.push(gauge(gx, gy, g, t.pct, elapsed, level || t.prov))

    // 오른쪽 네 줄
    const tx = gx + g + GAP
    const room = x0 + tileW - PAD_X - tx
    const whoW = textWidth(`${t.who} `)
    parts.push(`<g aria-label="${esc(`${t.who} ${t.what}`)}">`)
    text(tx, 12, t.who, `lab ${t.prov}`)
    text(tx + whoW, 12, fit(t.what, room - whoW), 'lab mut')
    parts.push('</g>')
    text(tx, 30, t.pct === undefined ? '—' : pctText(t.pct), `big ${t.pct === undefined ? 'faint' : level || 'ink'}`)
    const m = t.meter
    if (m && m.resetsAtMs !== undefined && m.resetsAtMs > now) {
      parts.push(resetIcon(tx, 47))
      text(tx + 12.5, 47, fit(untilText(m.resetsAtMs - now), room - 12.5), 'lab mut')
    }
    // 넷째 줄: 메모 > 묶은 다른 창 > 페이스. 컨텍스트가 붙은 타일은 그 바로 오른쪽에 퍼센트만
    const pace = m ? paceOf(m, now) : undefined
    const cs = t.ctx === undefined ? '' : pctText(t.ctx)
    const cw = cs ? textWidth(cs) + 8 : 0
    let shown4 = ''
    if (!t.note && t.other) {
      // 묶은 다른 창: 이름은 흐리게, 퍼센트는 얼마나 썼는지 색으로(60% 이상 주황, 80% 이상 빨강)
      const label = `${t.other.label} `
      shown4 = label + pctText(t.other.pct)
      parts.push(`<g class="sub" aria-label="${esc(shown4)}">`)
      text(tx, 63, label, 'lab mut')
      text(tx + textWidth(label), 63, pctText(t.other.pct), `lab ${levelOf(t.other.pct) || 'mut'}`)
      parts.push('</g>')
    } else {
      const [line4, cls4] = t.note ? [t.note, 'mut'] : pace ? [pace.text, pace.cls] : ['', 'mut']
      shown4 = line4 ? fit(line4, room - cw) : ''
      if (shown4) text(tx, 63, shown4, `lab ${cls4}`)
    }
    if (t.ctx !== undefined) text(tx + (shown4 ? textWidth(shown4) + 8 : 0), 63, cs, `lab ${levelOf(t.ctx) || 'mut'}`)
  })
  const total = Math.max(1, tiles.length) * tileW

  const style =
    `text{font-family:${FALLBACK_FONT}}` +
    `.ink{fill:#2b2420}.mut,.icoF{fill:#7a7066}.faint{fill:#a8a096}.cl{fill:#d0643c}.cx{fill:#3a68c8}.gm{fill:#7b55d6}.warn{fill:#c8800c}.hi{fill:#cc3f33}.ok{fill:#3f7d4e}` +
    `.trk{stroke:#2b2420;stroke-opacity:.12}.scl{stroke:#d0643c}.scx{stroke:#3a68c8}.sgm{stroke:#7b55d6}.swarn{stroke:#c8800c}.shi{stroke:#cc3f33}` +
    `.nd{fill:#1a1410}.tick{stroke:#2b2420;stroke-opacity:.35}.ln{stroke:#2b2420;stroke-opacity:.12;stroke-width:1}` +
    `@media (prefers-color-scheme:dark){.ink{fill:#f3ead8}.mut,.icoF{fill:#a89f8e}.faint{fill:#76705f}` +
    `.cl{fill:#e8875f}.cx{fill:#6fa3f0}.gm{fill:#b394f5}.warn{fill:#f0b040}.hi{fill:#f07060}.ok{fill:#7fbf8e}` +
    `.trk{stroke:#f3ead8;stroke-opacity:.14}.scl{stroke:#e8875f}.scx{stroke:#6fa3f0}.sgm{stroke:#b394f5}.swarn{stroke:#f0b040}.shi{stroke:#f07060}` +
    `.nd{fill:#fff6e6}.tick{stroke:#f3ead8;stroke-opacity:.4}.ln{stroke:#f3ead8}}`
  const defs = [...used].map(ch => `<path id="${glyphId(ch)}" d="${GLYPHS[ch]?.[1]}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${HEIGHT}" viewBox="0 0 ${total} ${HEIGHT}"><style>${style}</style><defs>${defs}</defs>${parts.join('')}</svg>`
  return { svg, width: total, height: HEIGHT }
}
