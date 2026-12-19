#!/usr/bin/env python3
"""인형 PNG 가볍게 하기 — 무거운 RGBA PNG를 256색 팔레트 PNG로 바꾼다.

배경: 2026-12-19 점검에서 도감 인형 174장 중 107장이 RGBA(78~289KB)로 남아
      총 14.8MB를 차지했다(나머지는 320×320 팔레트 PNG 약 20KB).
      처음 화면에 인형이 그려질 때까지 벡터 임시 그림이 잠깐 보이는 체감 로딩의 원인.

· 크기(가로×세로)·알파는 그대로 둔다 — 발밑 기준선·imgScale 계산이 변하지 않는다.
· 흰 배경·어두운 배경 합성 평균 오차가 4/255 미만이고 파일이 30% 이상 줄 때만 바꾼다.
· 사용법: python3 scripts/optimize_doll_pngs.py [--check]
"""
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOLLS = os.path.join(ROOT, 'assets', 'dolls')
CHECK = '--check' in sys.argv


def visible_error(a, b):
    aa = a[..., :3] * (a[..., 3:] / 255.0) + 255 * (1 - a[..., 3:] / 255.0)
    bb = b[..., :3] * (b[..., 3:] / 255.0) + 255 * (1 - b[..., 3:] / 255.0)
    return float(np.abs(aa - bb).mean())


def main():
    before = after = 0
    changed = []
    skipped = []
    for fn in sorted(os.listdir(DOLLS)):
        if not fn.lower().endswith('.png'):
            continue
        path = os.path.join(DOLLS, fn)
        size = os.path.getsize(path)
        before += size
        im = Image.open(path)
        if im.mode == 'P' and size < 60000:
            after += size
            continue
        rgba = im.convert('RGBA')
        q = rgba.quantize(colors=256, method=Image.Quantize.FASTOCTREE,
                          dither=Image.Dither.NONE)
        qr = q.convert('RGBA')
        err = visible_error(np.asarray(rgba, dtype=np.int16), np.asarray(qr, dtype=np.int16))
        tmp = path + '.opt.png'
        q.save(tmp, optimize=True)
        newsize = os.path.getsize(tmp)
        if err >= 4 or newsize > size * 0.7:
            os.remove(tmp)
            after += size
            skipped.append((fn, size, err))
            continue
        if CHECK:
            os.remove(tmp)
            after += newsize
            changed.append((fn, size, newsize, err))
        else:
            os.replace(tmp, path)
            after += newsize
            changed.append((fn, size, newsize, err))
    print('changed %d, skipped %d %s' % (len(changed), len(skipped), '(check only)' if CHECK else ''))
    for fn, a, b, err in sorted(changed, key=lambda x: -(x[1] - x[2]))[:12]:
        print('  %-34s %4dKB -> %3dKB  err %.2f' % (fn, a // 1024, b // 1024, err))
    if skipped:
        print('skipped:')
        for fn, a, err in skipped[:20]:
            print('  %-34s %4dKB  err %.2f' % (fn, a // 1024, err))
    print('total %dKB -> %dKB' % (before // 1024, after // 1024))


if __name__ == '__main__':
    main()
