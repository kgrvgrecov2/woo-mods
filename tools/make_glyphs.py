"""usage-band 패널용 Neo둥근모 글자 경로를 만든다.

데스크톱 앱과 편집기는 사용량 패널 SVG를 그림으로 그리는데, 그림 SVG에는 글꼴(@font-face)을 넣을 수 없다.
그래서 패널이 쓰는 글자만 Neo둥근모 TTF에서 윤곽선을 꺼내 SVG 경로로 바꿔 둔다(usage-band/hooks/neodgm-glyphs.ts).
도트 글꼴이라 윤곽이 도트 칸(64단위 = 1도트) 위의 직선뿐이어서 경로가 짧다.

글자 고르기: ASCII 전부와 —·, 그리고 usage-band/hooks 코드의 문자열에 나오는 한글 등.
패널에 새 글자를 쓰는 문자열을 더했으면 다시 돌린다:  python tools\\make_glyphs.py
외부 패키지 없이 TTF 표(cmap 4·12, loca, glyf, hmtx)를 직접 읽는다.
"""

from __future__ import annotations

import re
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TTF = ROOT / "pocket-pet" / "desktop" / "fonts" / "neodgm.ttf"
HOOKS = ROOT / "usage-band" / "hooks"
OUT = HOOKS / "neodgm-glyphs.ts"
SOURCES = ["register.tsx", "panel.ts", "format.ts", "codex.ts", "claude-cache.ts"]
EXTRA = "—·…"
UNIT = 64  # 글꼴 단위 → 도트


class Font:
    def __init__(self, data: bytes):
        self.b = data
        n = struct.unpack(">H", data[4:6])[0]
        self.t = {}
        for i in range(n):
            tag, _, off, ln = struct.unpack(">4sIII", data[12 + 16 * i : 28 + 16 * i])
            self.t[tag.decode("latin-1")] = (off, ln)
        head = self.t["head"][0]
        self.upm = self.u16(head + 18)
        self.long_loca = self.i16(head + 50) == 1
        hhea = self.t["hhea"][0]
        self.ascent, self.descent = self.i16(hhea + 4), self.i16(hhea + 6)
        self.n_hmetrics = self.u16(hhea + 34)
        self.cmap = self._cmap()

    def u16(self, o: int) -> int:
        return struct.unpack(">H", self.b[o : o + 2])[0]

    def i16(self, o: int) -> int:
        return struct.unpack(">h", self.b[o : o + 2])[0]

    def u32(self, o: int) -> int:
        return struct.unpack(">I", self.b[o : o + 4])[0]

    def _cmap(self) -> dict[int, int]:
        base = self.t["cmap"][0]
        best = None
        for i in range(self.u16(base + 2)):
            rec = base + 4 + 8 * i
            pid, eid, off = self.u16(rec), self.u16(rec + 2), self.u32(rec + 4)
            fmt = self.u16(base + off)
            if pid in (0, 3) and fmt in (4, 12) and (best is None or fmt > best[0]):
                best = (fmt, base + off)
        if best is None:
            raise SystemExit("cmap 4·12 표가 없다")
        fmt, o = best
        out: dict[int, int] = {}
        if fmt == 12:
            for g in range(self.u32(o + 12)):
                start, end, gid = struct.unpack(">III", self.b[o + 16 + 12 * g : o + 28 + 12 * g])
                for c in range(start, end + 1):
                    out[c] = gid + c - start
            return out
        seg = self.u16(o + 6) // 2
        ends, starts = o + 14, o + 16 + 2 * seg
        deltas, ranges = starts + 2 * seg, starts + 4 * seg
        for s in range(seg):
            end, start = self.u16(ends + 2 * s), self.u16(starts + 2 * s)
            delta, ro = self.i16(deltas + 2 * s), self.u16(ranges + 2 * s)
            for c in range(start, end + 1):
                if c == 0xFFFF:
                    continue
                if ro == 0:
                    gid = (c + delta) & 0xFFFF
                else:
                    gid = self.u16(ranges + 2 * s + ro + 2 * (c - start))
                    gid = (gid + delta) & 0xFFFF if gid else 0
                if gid:
                    out[c] = gid
        return out

    def advance(self, gid: int) -> int:
        o = self.t["hmtx"][0]
        return self.u16(o + 4 * min(gid, self.n_hmetrics - 1))

    def contours(self, gid: int) -> list[list[tuple[int, int, bool]]] | None:
        loca = self.t["loca"][0]
        if self.long_loca:
            start, end = self.u32(loca + 4 * gid), self.u32(loca + 4 * gid + 4)
        else:
            start, end = 2 * self.u16(loca + 2 * gid), 2 * self.u16(loca + 2 * gid + 2)
        if start == end:
            return []  # 빈 글자(공백)
        o = self.t["glyf"][0] + start
        n = self.i16(o)
        if n < 0:
            return self._composite(o + 10)
        ends = [self.u16(o + 10 + 2 * i) for i in range(n)]
        npts = ends[-1] + 1 if ends else 0
        p = o + 10 + 2 * n
        p += 2 + self.u16(p)  # instructions
        flags: list[int] = []
        while len(flags) < npts:
            f = self.b[p]
            p += 1
            flags.append(f)
            if f & 8:
                r = self.b[p]
                p += 1
                flags.extend([f] * r)

        def coords(short_bit: int, same_bit: int) -> list[int]:
            nonlocal p
            v, out = 0, []
            for f in flags:
                if f & short_bit:
                    d = self.b[p]
                    p += 1
                    v += d if f & same_bit else -d
                elif not f & same_bit:
                    v += self.i16(p)
                    p += 2
                out.append(v)
            return out

        xs = coords(2, 16)
        ys = coords(4, 32)
        out, s = [], 0
        for e in ends:
            out.append([(xs[i], ys[i], bool(flags[i] & 1)) for i in range(s, e + 1)])
            s = e + 1
        return out

    def _composite(self, p: int) -> list[list[tuple[int, int, bool]]] | None:
        """겹친 글자(한글은 자모 조각을 옮겨 겹친다): 조각마다 옮기고(늘이고) 이어 붙인다"""
        out: list[list[tuple[int, int, bool]]] = []
        while True:
            flags, gid = self.u16(p), self.u16(p + 2)
            p += 4
            if flags & 1:  # 인자가 16비트
                a, b = self.i16(p), self.i16(p + 2)
                p += 4
            else:
                a, b = struct.unpack(">bb", self.b[p : p + 2])
                p += 2
            if not flags & 2:
                return None  # 점 맞추기(xy가 아닌 인자): 이 글꼴에는 없다
            sx = sy = 1.0
            r01 = r10 = 0.0
            f2 = lambda o: self.i16(o) / 16384
            if flags & 8:
                sx = sy = f2(p)
                p += 2
            elif flags & 0x40:
                sx, sy = f2(p), f2(p + 2)
                p += 4
            elif flags & 0x80:
                sx, r01, r10, sy = f2(p), f2(p + 2), f2(p + 4), f2(p + 6)
                p += 8
            part = self.contours(gid)
            if part is None:
                return None
            for c in part:
                out.append([(round(x * sx + y * r10 + a), round(x * r01 + y * sy + b), on) for x, y, on in c])
            if not flags & 0x20:
                return out


def num(v: float) -> str:
    r = round(v, 3)
    return str(int(r)) if r == int(r) else f"{r:g}"


def path_of(contours: list[list[tuple[int, int, bool]]]) -> str:
    """글꼴 단위 윤곽 → 도트 단위 경로(기준선이 y=0, 아래가 +). 곧은 변은 h·v로 줄인다"""
    out = []
    for c in contours:
        if any(not on for _, _, on in c):
            # 곡선이 있으면(이 글꼴에는 없다) 절대 좌표 Q로 그대로 옮긴다
            pts = [(x / UNIT, -y / UNIT, on) for x, y, on in c]
            seq = []
            start = next((i for i, q in enumerate(pts) if q[2]), 0)
            pts = pts[start:] + pts[:start]
            seq.append(f"M{num(pts[0][0])} {num(pts[0][1])}")
            i = 1
            while i <= len(pts):
                x, y, on = pts[i % len(pts)]
                if on:
                    seq.append(f"L{num(x)} {num(y)}")
                    i += 1
                else:
                    nx, ny, non = pts[(i + 1) % len(pts)]
                    ex, ey = (nx, ny) if non else ((x + nx) / 2, (y + ny) / 2)
                    seq.append(f"Q{num(x)} {num(y)} {num(ex)} {num(ey)}")
                    i += 2 if non else 1
            out.append("".join(seq) + "Z")
            continue
        pts = [(x / UNIT, -y / UNIT) for x, y, _ in c]
        x0, y0 = pts[0]
        seq = [f"M{num(x0)} {num(y0)}"]
        px, py = x0, y0
        for x, y in pts[1:]:
            if y == py:
                seq.append(f"h{num(x - px)}")
            elif x == px:
                seq.append(f"v{num(y - py)}")
            else:
                seq.append(f"l{num(x - px)} {num(y - py)}")
            px, py = x, y
        out.append("".join(seq) + "z")
    return "".join(out)


def wanted_chars() -> list[str]:
    chars = {chr(c) for c in range(0x20, 0x7F)} | set(EXTRA)
    for name in SOURCES:
        code = (HOOKS / name).read_text(encoding="utf-8")
        code = re.sub(r"/\*.*?\*/", "", code, flags=re.S)
        code = re.sub(r"(^|\s)//.*$", "", code, flags=re.M)
        for lit in re.findall(r"'(?:[^'\\\n]|\\.)*'|\"(?:[^\"\\\n]|\\.)*\"|`(?:[^`\\]|\\.)*`", code):
            chars |= {ch for ch in lit[1:-1] if ord(ch) >= 0x80}
    return sorted(chars)


def main() -> None:
    font = Font(TTF.read_bytes())
    if font.upm != 16 * UNIT:
        raise SystemExit(f"글꼴 단위가 {font.upm}: 16도트(1024단위)로 만든 글꼴이 아니다")
    rows, missing = [], []
    for ch in wanted_chars():
        gid = font.cmap.get(ord(ch))
        cs = font.contours(gid) if gid else None
        if cs is None:
            missing.append(ch)
            continue
        key = ch.replace("\\", "\\\\").replace("'", "\\'")
        rows.append(f"  '{key}': [{num(font.advance(gid) / UNIT)}, '{path_of(cs)}'],")
    text = (
        "// Neo둥근모(NeoDunggeunmo) v1.601 글자 경로, SIL OFL 1.1 — fonts/LICENSE-neodgm.txt\n"
        "// tools/make_glyphs.py 가 만든 파일: 고치지 말고 다시 만든다.\n"
        "// 그림 SVG에는 글꼴을 넣을 수 없어서, 패널이 쓰는 글자의 윤곽을 도트 단위 경로로 둔다.\n"
        "// [폭(도트), 경로(기준선 y=0, 아래가 +)]. 한 글자 높이(em)는 16도트, 기준선 위 12 · 아래 4.\n"
        f"export const EM = 16\n"
        f"export const ASCENT = {num(font.ascent / UNIT)}\n"
        f"export const DESCENT = {num(-font.descent / UNIT)}\n"
        "export const GLYPHS: Record<string, readonly [number, string]> = {\n" + "\n".join(rows) + "\n}\n"
    )
    OUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(rows)}글자 → {OUT.relative_to(ROOT)} ({len(text.encode('utf-8')):,} bytes)")
    if missing:
        print("글꼴에 없음:", "".join(missing), file=sys.stderr)


if __name__ == "__main__":
    main()
