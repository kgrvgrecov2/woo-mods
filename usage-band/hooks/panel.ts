// 데스크톱 앱용 사용량 패널: 회색 띠 안에 계측기 행 두 줄을 그린 SVG 한 장.
//
//   ■ Claude  │ 5H          ↻ 2h 13m │ 7D          ↻ 3d 22h │ FABLE 7D    ↻ 3d 22h
//     ctx 19% │  30% ▮▮▮▮▮▯▯▯▢▯▯▯  -26 │  61% ▮▮▮▮▮▮▮▢▮▯▯▯  +17 │  91% ▮▮▮▮▮▮▮▢▮▮▮▮  +47
//   ──────────┼──────────────────────┼──────────────────────┼──────────────────────
//   ■ Codex   │                      │ 7D              ↻ 7d │
//     39분 전 │                      │   0% ▢▯▯▯▯▯▯▯▯▯▯▯  +0 │
//
// 카드 없이 열 사이 가는 선으로 나누고, 숫자는 고정폭 글꼴로 자리를 맞춘다. 색으로 세 가지를 나눈다.
//   · 누구 한도인지: 이름 앞 네모와 막대(Claude 클레이, Codex 코발트)
//   · 얼마나 썼는지: 60% 이상 주황, 80% 이상 빨강(퍼센트와 막대 모두)
//   · 페이스: 막대의 테두리 친 칸이 "지금까지 흐른 시간"(5시간 창은 5시간, 주간은 7일 기준)이고, 쓴 양이 그보다
//     5 넘게 앞서면 +N(주황), 5 넘게 뒤지면 -N(초록)
// 열은 줄끼리 같은 창을 위아래로 맞추고(Codex에 5시간 창이 없으면 그 자리는 비운다), 어느 줄도 수치가 없는 열은 뺀다.
//
// 글꼴은 Geist(Vercel): 숫자·이름표는 Geist Mono, 이름은 Geist. 앱은 이 SVG를 그림으로 그리는데 그림 SVG에는
// 글꼴(@font-face)을 넣을 수 없어서, 글자를 윤곽 경로(geist-glyphs.ts, tools/make_glyphs.py)로 그린다. 그래서 어느
// PC에서나 같은 모양이고 너비도 정확히 잰다. 경로가 없는 글자(한글 메모 등)만 시스템 글꼴로 대신 그린다.
// 데스크톱 앱의 회색 띠는 화면 배율 200%에서 안쪽이 약 745px이라 그 너비에 맞춘다.

import { pctText, type BandRow, type Meter } from './format'
import { EM, FACES, type Face } from './geist-glyphs'

type FaceName = keyof typeof FACES
const FALLBACK_FONT = `'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif`
const LAB = 10.5 // 이름표·남은 시간·페이스·이름 밑 글자
const VAL = 14 // 퍼센트
const NAME = 12.5 // Claude·Codex
const ROW_H = 42
const PAD_X = 12
const VAL_W = 38 // "100%"가 들어가는 자리(오른쪽 맞춤)
const PACE_W = 28 // "+100"이 들어가는 자리(오른쪽 맞춤)
const SEG_W = 9 // 막대 한 칸의 너비(대략): 자리가 넓으면 칸 수가 는다
const SEG_GAP = 2
const SEG_H = 8
const DOT = 7
const COLS = 3
export const WIDTH = 740

/** 누구 한도인지: 막대·네모 색 클래스 */
const PROVIDER: Record<string, string> = { Claude: 'cl', Codex: 'cx' }

/** 얼마나 썼는지: 퍼센트·막대 색 클래스(낮으면 공급자 색) */
const levelOf = (pct: number) => (pct >= 80 ? 'hi' : pct >= 60 ? 'warn' : '')

const HOUR = 3_600_000
const windowOf = (m: Meter) => (m.label === '5시간' ? 5 * HOUR : 7 * 24 * HOUR)

/** 이름표: 5H · 7D · FABLE 7D(모델별 주간) */
export function labelOf(m: Meter): string {
  if (m.label === '5시간') return '5H'
  if (m.label === '주간') return '7D'
  return /^[\x20-\x7e]+$/.test(m.label) ? `${m.label.toUpperCase()} 7D` : m.label
}

/** 남은 시간을 짧게: "3d 22h", "2h 13m", "45m", "now" */
export function shortUntil(ms: number): string {
  if (ms <= 60_000) return 'now'
  const totalMin = Math.floor(ms / 60_000)
  const d = Math.floor(totalMin / 1440)
  const h = Math.floor((totalMin % 1440) / 60)
  const m = totalMin % 60
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
  return `${m}m`
}

/** 글자체마다: 크기(px)와 글자 사이(em) */
const STYLE: Record<'lab' | 'val' | 'name', { face: FaceName; size: number; track: number }> = {
  lab: { face: 'mono', size: LAB, track: 0.02 },
  val: { face: 'monoB', size: VAL, track: -0.02 },
  name: { face: 'sans', size: NAME, track: -0.01 },
}

/** 한 글자 폭(em): Geist의 폭, 경로가 없는 글자는 한글·기호 1em, 그 밖 0.6em(시스템 글꼴 어림) */
const advanceOf = (face: Face, ch: string) => {
  const g = face.glyphs[ch]
  return g ? g[0] / EM : (ch.codePointAt(0) ?? 0) < 0x80 ? 0.6 : 1
}

/** 글자 너비(px) */
export function textWidth(s: string, kind: keyof typeof STYLE = 'lab'): number {
  const st = STYLE[kind]
  const face = FACES[st.face]
  let w = 0
  for (const ch of s) w += advanceOf(face, ch) + st.track
  return Math.ceil(w * st.size)
}

const glyphId = (face: FaceName, ch: string) => `${face}${(ch.codePointAt(0) ?? 0).toString(16)}`

/** 글자 줄 하나를 경로로: (x, y)는 줄의 왼쪽(end면 오른쪽) 끝과 세로 가운데. 쓴 글자는 used에 모은다 */
function glyphRun(used: Map<string, string>, kind: keyof typeof STYLE, x: number, y: number, s: string, cls: string, end: boolean): string {
  const st = STYLE[kind]
  const face = FACES[st.face]
  const k = st.size / EM
  const left = end ? x - textWidth(s, kind) : x
  // 세로 가운데 → 기준선: 글꼴 높이(ascent+descent)의 가운데가 기준선 위 (ascent-descent)/2
  const base = y + ((face.ascent - face.descent) / 2) * k
  let pen = 0
  const kids: string[] = []
  for (const ch of s) {
    const g = face.glyphs[ch]
    if (g) {
      if (g[1]) {
        used.set(glyphId(st.face, ch), g[1])
        kids.push(`<use href="#${glyphId(st.face, ch)}" x="${+pen.toFixed(1)}"/>`)
      }
    } else if (ch.trim()) {
      kids.push(`<text x="${+pen.toFixed(1)}" y="0" font-size="${EM}">${esc(ch)}</text>`)
    }
    pen += (advanceOf(face, ch) + st.track) * EM
  }
  // aria-label: 경로로 그린 글자를 그대로 남겨 둔다(읽기 도구·시험이 찾는다)
  return `<g aria-label="${esc(s).replace(/"/g, '&quot;')}" class="${cls}" transform="translate(${+left.toFixed(2)} ${+base.toFixed(2)}) scale(${+k.toFixed(4)})">${kids.join('')}</g>`
}

/** 다시 차는 때 아이콘(↻): 지름 9px, 오른쪽 끝이 x */
const resetIcon = (x: number, y: number) =>
  `<g class="ico" transform="translate(${x - 9} ${y - 4.5})"><path d="M7.6 2.2A3.8 3.8 0 1 0 8.3 5.4" fill="none" stroke-width="1.2" stroke-linecap="round"/><path d="M8.6 0.4V3H6" fill="none" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></g>`

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** 지금까지 흐른 시간(창 길이에 대한 %). 리셋 시각을 모르면 undefined */
export function elapsedPct(m: Meter, now: number): number | undefined {
  if (m.resetsAtMs === undefined || m.resetsAtMs <= now) return undefined
  return Math.max(0, Math.min(100, (1 - (m.resetsAtMs - now) / windowOf(m)) * 100))
}

/** 페이스: 쓴 양 - 흐른 시간. 5 넘게 앞서면 +N(주황), 5 넘게 뒤지면 -N(초록), 그 안이면 흐리게 */
export function paceOf(m: Meter, now: number): { delta: number; text: string; cls: string } | undefined {
  const e = elapsedPct(m, now)
  if (m.pct === undefined || e === undefined) return undefined
  const delta = Math.round(m.pct - e)
  const text = delta > 0 ? `+${delta}` : `${delta}`
  return { delta, text, cls: delta > 5 ? 'warn' : delta < -5 ? 'ok' : 'faint' }
}

export function panelSvg(rows: BandRow[], now: number, width = WIDTH): { svg: string; width: number; height: number } {
  // 이름 밑 작은 글자: 메모(옛 기록·못 받는 까닭)가 있으면 그것을, 없으면 컨텍스트. 메모는 뭔가 어긋났을 때만 생기므로
  // 그때는 컨텍스트보다 먼저 보여야 한다
  const noteOf = (r: BandRow) => (r.note ?? '').replace(/ 기록(?= ·|$)/, '')
  const subOf = (r: BandRow) => (r.note ? noteOf(r) : r.tail ? `ctx ${pctText(r.tail.pct)}` : '')
  const textX = DOT + 6
  const nameW = Math.max(84, ...rows.map(r => textX + Math.max(textWidth(r.name, 'name'), textWidth(subOf(r))) + 14))

  // 열 자리: 빈칸(undefined)도 자리를 지켜 줄끼리 같은 창이 위아래로 맞게 하고, 어느 줄도 수치가 없는 열은 뺀다
  const n = Math.max(0, ...rows.map(r => r.meters.length))
  const shown = Array.from({ length: n }, (_, c) => c)
    .filter(c => rows.some(r => r.meters[c]?.pct !== undefined))
    .slice(0, COLS)
  const cellW = Math.floor((width - nameW) / Math.max(1, shown.length)) // 보이는 열끼리 너비를 나눈다
  const height = Math.max(1, rows.length) * ROW_H

  const parts: string[] = []
  const used = new Map<string, string>() // 그린 글자: 경로를 <defs>에 한 번씩만 둔다
  /** 글자 줄: cls의 첫 낱말(lab·val·name)이 글자체 */
  const text = (x: number, y: number, s: string, cls: string, end = false) =>
    parts.push(glyphRun(used, cls.split(' ')[0] as keyof typeof STYLE, x, y, s, cls, end))
  const rect = (x: number, y: number, w: number, h: number, cls: string, rx = 1) =>
    parts.push(`<rect x="${+x.toFixed(2)}" y="${y}" width="${+w.toFixed(2)}" height="${h}" rx="${rx}" class="${cls}"/>`)

  // 열 사이·줄 사이 가는 선
  shown.forEach((_, i) => parts.push(`<path class="ln" d="M${nameW + i * cellW + 0.5} 0V${height}"/>`))
  for (let k = 1; k < rows.length; k++) parts.push(`<path class="ln" d="M0 ${k * ROW_H + 0.5}H${nameW + shown.length * cellW}"/>`)

  rows.forEach((r, ri) => {
    const y = ri * ROW_H
    const prov = PROVIDER[r.name] ?? 'cl'
    const top = y + 15
    const bot = y + 29

    // 이름과 그 밑 작은 글자(메모가 있으면 메모, 아니면 컨텍스트)
    rect(0, top - DOT / 2, DOT, DOT, prov, 2)
    text(textX, top, r.name, 'name ink')
    if (r.note) {
      text(textX, bot, noteOf(r), 'lab mut')
    } else if (r.tail) {
      text(textX, bot, 'ctx', 'lab mut')
      text(textX + textWidth('ctx '), bot, pctText(r.tail.pct), `lab ${levelOf(r.tail.pct) || 'mut'}`)
    }

    shown.forEach((c, i) => {
      const m = r.meters[c]
      if (!m) return // 이 줄에는 없는 창: 자리만 비워 둔다
      const x0 = nameW + i * cellW + PAD_X
      const x1 = nameW + (i + 1) * cellW - PAD_X
      // 윗줄: 어느 창인지 · 다시 차는 때까지
      text(x0, top, labelOf(m), 'lab mut')
      if (m.pct !== undefined && m.resetsAtMs !== undefined && m.resetsAtMs > now) {
        const until = shortUntil(m.resetsAtMs - now)
        text(x1, top, until, 'lab mut', true)
        parts.push(resetIcon(x1 - textWidth(until) - 4, top))
      }

      // 아랫줄: 퍼센트 · 칸 막대(흐른 시간 칸에 테두리) · 페이스
      if (m.pct === undefined) {
        text(x0 + VAL_W, bot, '—', 'val faint', true)
        return
      }
      const level = levelOf(m.pct)
      text(x0 + VAL_W, bot, pctText(m.pct), `val ${level || 'ink'}`, true)
      const bx0 = x0 + VAL_W + 8
      const bx1 = x1 - PACE_W - 6
      const segs = Math.max(10, Math.round((bx1 - bx0 + SEG_GAP) / (SEG_W + SEG_GAP)))
      const segW = (bx1 - bx0 - (segs - 1) * SEG_GAP) / segs
      const lit = m.pct <= 0 ? 0 : Math.max(1, Math.round((Math.min(100, m.pct) / 100) * segs))
      const e = elapsedPct(m, now)
      const tick = e === undefined ? -1 : Math.min(segs - 1, Math.floor((e / 100) * segs))
      const sy = bot - SEG_H / 2
      for (let k = 0; k < segs; k++) {
        const sx = bx0 + k * (segW + SEG_GAP)
        rect(sx, sy, segW, SEG_H, k < lit ? level || prov : 'trk')
        if (k === tick) rect(sx + 0.5, sy + 0.5, segW - 1, SEG_H - 1, 'tk')
      }
      const pace = paceOf(m, now)
      if (pace) text(x1, bot, pace.text, `lab ${pace.cls}`, true)
    })
  })
  const total = nameW + Math.max(1, shown.length) * cellW

  const style =
    `text{font-family:${FALLBACK_FONT}}.ico{stroke:#73726c}` +
    `.ink{fill:#1f1e1d}.mut{fill:#73726c}.faint{fill:#a3a29c}` +
    `.cl{fill:#c96442}.cx{fill:#3d6bd9}.warn{fill:#b8730f}.hi{fill:#c8463d}.ok{fill:#3f7d4e}` +
    `.trk{fill:#1f1e1d;fill-opacity:.09}.ln{stroke:#1f1e1d;stroke-opacity:.1;stroke-width:1;fill:none}` +
    `.tk{fill:none;stroke:#1f1e1d;stroke-width:1}` +
    `@media (prefers-color-scheme:dark){.ink{fill:#f5f4ef}.mut{fill:#a6a59f}.faint{fill:#75746f}` +
    `.cl{fill:#e08060}.cx{fill:#7c9cf5}.warn{fill:#e3a440}.hi{fill:#f07068}.ok{fill:#7fbf8e}` +
    `.trk{fill:#f5f4ef;fill-opacity:.1}.ln{stroke:#f5f4ef}.tk{stroke:#f5f4ef}.ico{stroke:#a6a59f}}`
  const defs = [...used].map(([id, d]) => `<path id="${id}" d="${d}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${height}" viewBox="0 0 ${total} ${height}"><style>${style}</style><defs>${defs}</defs>${parts.join('')}</svg>`
  return { svg, width: total, height }
}
