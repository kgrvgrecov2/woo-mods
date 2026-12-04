r"""usage-band 패널용 Geist 글자 경로를 만든다.

데스크톱 앱과 편집기는 사용량 패널 SVG를 그림으로 그리는데, 그림 SVG에는 글꼴(@font-face·data:)을 넣을 수 없다
(넣으면 앱이 alt 글자만 보여 준다). 그래서 패널이 쓰는 글자를 Geist TTF에서 윤곽선으로 꺼내 SVG 경로로 둔다
(usage-band/hooks/geist-glyphs.ts). 경로가 없는 글자(한글 메모 등)는 패널이 시스템 글꼴로 대신 그린다.

글꼴 파일은 저장소에 넣지 않는다. Geist 릴리스(https://github.com/vercel/geist-font/releases, SIL OFL 1.1)를 받아
압축을 푼 폴더를 주고 다시 만든다:

    python tools\make_glyphs.py <압축을 푼 폴더>

외부 패키지 없이 TTF 표(cmap 4·12, loca, glyf, hmtx)를 직접 읽는다. 겹친 글자와 곡선(2차 베지어)도 다룬다.
"""

from __future__ import annotations

import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "usage-band" / "hooks" / "geist-glyphs.ts"
ASCII = "".join(chr(c) for c in range(0x20, 0x7F))
# 글자체: 이름 → (TTF 상대 경로, 뽑을 글자). mono는 이름표·남은 시간·페이스·메모, monoB는 퍼센트, sans는 Claude·Codex
FACES = {
    "mono": ("GeistMono/ttf/GeistMono-Regular.ttf", ASCII + "↻—·±−…"),
    "monoB": ("GeistMono/ttf/GeistMono-SemiBold.ttf", ASCII + "—−"),
    "sans": ("Geist/ttf/Geist-SemiBold.ttf", ASCII),
}
EM = 100  # 경로 좌표: 한 글자 높이(em)를 100으로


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
            pid, off = self.u16(rec), self.u32(rec + 4)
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
        """겹친 글자: 조각마다 옮기고(늘이고) 이어 붙인다"""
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
                return None  # 점 맞추기(xy가 아닌 인자): 다루지 않는다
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
    r = round(v, 1)
    return str(int(r)) if r == int(r) else f"{r:g}"


def path_of(contours: list[list[tuple[int, int, bool]]], k: float) -> str:
    """글꼴 단위 윤곽 → em=100 경로(기준선이 y=0, 아래가 +). 곧은 변은 L·H·V, 곡선은 Q"""
    out = []
    for c in contours:
        pts = [(x * k, -y * k, on) for x, y, on in c]
        if not pts:
            continue
        # 시작점은 곡선 위의 점. 없으면(모두 조절점) 첫 두 조절점의 가운데를 넣는다
        i0 = next((i for i, q in enumerate(pts) if q[2]), None)
        if i0 is None:
            (ax, ay, _), (bx, by, _) = pts[0], pts[1 % len(pts)]
            pts = [((ax + bx) / 2, (ay + by) / 2, True)] + pts[1:] + pts[:1]
        else:
            pts = pts[i0:] + pts[:i0]
        sx, sy, _ = pts[0]
        seq = [f"M{num(sx)} {num(sy)}"]
        px, py = sx, sy
        i, n = 1, len(pts)
        while i <= n:
            x, y, on = pts[i % n]
            if on:
                if i == n:
                    break  # 처음 점으로 돌아왔다: Z가 닫는다
                if num(y) == num(py):
                    seq.append(f"H{num(x)}")
                elif num(x) == num(px):
                    seq.append(f"V{num(y)}")
                else:
                    seq.append(f"L{num(x)} {num(y)}")
                px, py = x, y
                i += 1
            else:
                nx, ny, non = pts[(i + 1) % n]
                ex, ey = (nx, ny) if non else ((x + nx) / 2, (y + ny) / 2)
                seq.append(f"Q{num(x)} {num(y)} {num(ex)} {num(ey)}")
                px, py = ex, ey
                i += 2 if non else 1
        out.append("".join(seq) + "Z")
    return "".join(out)


def ts_key(ch: str) -> str:
    return "'" + ch.replace("\\", "\\\\").replace("'", "\\'") + "'"


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    src = Path(sys.argv[1])
    if (src / "geist-font").is_dir():
        src = src / "geist-font"
    blocks, total = [], 0
    for face, (rel, chars) in FACES.items():
        font = Font((src / rel).read_bytes())
        k = EM / font.upm
        rows, missing = [], []
        for ch in sorted(set(chars)):
            gid = font.cmap.get(ord(ch))
            cs = font.contours(gid) if gid else None
            if cs is None:
                missing.append(ch)
                continue
            rows.append(f"      {ts_key(ch)}: [{num(font.advance(gid) * k)}, '{path_of(cs, k)}'],")
        lines = [
            f"  {face}: {{",
            f"    ascent: {num(font.ascent * k)},",
            f"    descent: {num(-font.descent * k)},",
            "    glyphs: {",
            *rows,
            "    },",
            "  },",
        ]
        blocks.append("\n".join(lines))
        total += len(rows)
        if missing:
            print(f"{face}: 글꼴에 없음 {''.join(missing)}", file=sys.stderr)
    text = "\n".join(
        [
            "// Geist · Geist Mono(Vercel) 글자 경로, SIL OFL 1.1 — fonts/LICENSE-geist.txt",
            "// tools/make_glyphs.py 가 만든 파일: 고치지 말고 다시 만든다.",
            "// 그림 SVG에는 글꼴을 넣을 수 없어서, 패널이 쓰는 글자의 윤곽을 경로로 둔다.",
            "// [폭, 경로]: 한 글자 높이(em)가 100, 기준선 y=0, 아래가 +.",
            f"export const EM = {EM}",
            "export type Face = { ascent: number; descent: number; glyphs: Record<string, readonly [number, string]> }",
            "export const FACES: Record<'mono' | 'monoB' | 'sans', Face> = {",
            *blocks,
            "}",
            "",
        ]
    )
    OUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{total}글자 → {OUT.relative_to(ROOT)} ({len(text.encode('utf-8')):,} bytes)")


if __name__ == "__main__":
    main()
