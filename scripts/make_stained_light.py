"""스테인드글라스 빛그림자 그림을 만든다 — assets/myroom/antique_room_fx.png 의 유리 도안을 벽과 바닥에 원근 투사.
실행: python3 scripts/make_stained_light.py   →  assets/myroom/antique_room_fx_light.webp
결과는 네 칸(왼쪽 = 벽, 오른쪽 = 바닥 / 위 = 색을 먹이는 층 multiply, 아래 = 빛을 더하는 층 screen). 각 칸이 방 틀 전체 크기다."""
import os
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'myroom')
W, H = 720, 600                       # 방 무대 비율 1.2 : 1
WALL = [(.24, .09), (.52, .18), (.56, .50), (.26, .42)]
FLOOR = [(.20, .56), (.64, .60), (.82, .95), (.26, .93)]
BLUR = {'wall': 1.1, 'floor': 1.2}    # 방 틀 폭 360px 기준 — 창살 무늬가 뭉개지지 않을 만큼만

src = Image.open(os.path.join(ROOT, 'antique_room_fx.png')).convert('RGBA')
sw, sh = src.size
src = src.crop((round(sw * .16), round(sh * .11), round(sw * .84), round(sh * .72)))
src = src.resize((src.width * 3, src.height * 3), Image.LANCZOS)
raw = np.asarray(src).astype(float) / 255
lum = raw[..., :3] @ [.299, .587, .114]
h, w = lum.shape
ny, nx = np.mgrid[0:h, 0:w]
nx, ny = (nx / w - .5) * 2, ny / h
arch = np.where(ny < .42, np.sqrt(nx ** 2 + ((.42 - ny) / .42) ** 2), np.abs(nx))
mask = np.clip((lum - .26) / .22, 0, 1) * raw[..., 3] * np.clip((.96 - arch) / .14, 0, 1) * np.clip((1 - ny) / .12, 0, 1)
col = np.asarray(ImageEnhance.Color(src.convert('RGB')).enhance(1.75)).astype(float) / 255
rose = np.exp(-(nx ** 2 / .35 + (ny - .48) ** 2 / .22))[..., None]
col = np.clip(col * (1 - rose * [0, .12, 0]) + rose * [.16, -.07, .11], 0, 1)
yellow = np.clip(np.minimum(col[..., 0], col[..., 1]) - col[..., 2], 0, 1)[..., None]
col = np.clip(col * (1 - yellow * [0, .30, 0]) + yellow * [0, 0, .12], 0, 1) ** 1.7    # 형광 노랑은 살구·금빛으로, 전체는 보석처럼 깊게


def project(rgb, quad, blur):
    """유리 그림을 네 꼭짓점 자리에 투사한다. 번질 때 가장자리가 검게 뜨지 않게 색에 투명도를 곱해 둔다."""
    dst = [(x * W, y * H) for x, y in quad]
    rows, rhs = [], []
    for (x, y), (u, v) in zip(dst, [(0, 0), (w, 0), (w, h), (0, h)]):
        rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        rhs += [u, v]
    k = np.linalg.solve(np.array(rows, float), np.array(rhs, float))
    out = []
    for ch in (rgb[..., 0] * mask, rgb[..., 1] * mask, rgb[..., 2] * mask, mask):
        im = Image.fromarray(ch.astype('float32'), 'F').transform((W, H), Image.PERSPECTIVE, k, Image.BILINEAR)
        im = Image.fromarray((np.clip(np.asarray(im), 0, 1) * 255).round().astype('uint8'))
        out.append(np.asarray(im.filter(ImageFilter.GaussianBlur(blur * W / 360))).astype(float) / 255)
    p = np.stack(out, -1)
    rgb = np.where(p[..., 3:] > .004, p[..., :3] / np.maximum(p[..., 3:], .004), 0)
    return np.concatenate([np.clip(rgb, 0, 1), p[..., 3:]], -1)


rows = [np.concatenate([project(c, WALL, BLUR['wall']), project(c, FLOOR, BLUR['floor'])], 1) for c in (np.clip(.30 + .95 * col, 0, 1), col)]
sheet = np.concatenate(rows)
out = os.path.join(ROOT, 'antique_room_fx_light.webp')
Image.fromarray((sheet * 255).round().astype('uint8'), 'RGBA').save(out, quality=82, method=6)
print(out, os.path.getsize(out))
