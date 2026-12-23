"""核对一个目录里的宠物图：python sheets.py <目录>
每张的尺寸、帧数、解开后内存。规格来自 assets-manifest.js。"""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

MB = 1024 * 1024
# 17 MB：最大的 idle 解开 16.7 MB，红米 Note 13 Pro+ 五个宠物连着换，61 帧，内存警告 0（12-23）
MAX_MEM, MAX_SIDE, ASK_SIDE = 17 * MB, 4096, 2048


def spec():
    js = Path(__file__).with_name('manifest-check.js')
    return json.loads(subprocess.check_output(['node', str(js), '--dump']))


def look(root, s):
    """返回 (尺寸, 解开后字节, 问题列表)"""
    p = root / s['file']
    if not p.exists():
        return None, 0, ['没有这张图']
    try:
        with Image.open(p) as im:
            a = im.convert('RGBA').getchannel('A')
    except Exception as e:
        return None, 0, [f'打不开 {e}']
    w, h = a.size
    mem, bad = w * h * 4, []
    rows = -(-s['frames'] // s['cols'])
    want = (s['cols'] * s['w'], rows * s['h'])
    if (w, h) != want:
        bad.append(f'尺寸 {w}×{h}，应为 {want[0]}×{want[1]}')
    else:
        full = []
        for i in range(rows * s['cols']):
            x, y = i % s['cols'] * s['w'], i // s['cols'] * s['h']
            if a.crop((x, y, x + s['w'], y + s['h'])).getbbox():
                full.append(i)
        if full != list(range(s['frames'])):
            bad.append(f"有画面的格子 {len(full)} 个，应为前 {s['frames']} 格")
    if mem > MAX_MEM:
        bad.append(f'解开后 {mem / MB:.1f} MB，超过 17 MB')
    if max(w, h) > MAX_SIDE:
        bad.append('有一边超过 4096')
    return (w, h), mem, bad


def main(root):
    specs = spec()
    with ThreadPoolExecutor(4) as ex:
        rows = list(ex.map(lambda s: look(root, s), specs))
    names = {s['file'] for s in specs}
    extra = sorted(str(p.relative_to(root)) for p in root.rglob('*.webp') if str(p.relative_to(root)) not in names)
    for s, (size, mem, bad) in zip(specs, rows):
        side = f'{size[0]}×{size[1]}' if size else '-'
        wait = '  iPhone 待真机' if size and max(size) > ASK_SIDE else ''
        print(f"{'不过' if bad else '过  '} {s['file']}  {side}  {mem / MB:.1f} MB{wait}{'  ' + '；'.join(bad) if bad else ''}")
    for f in extra:
        print(f'不过 {f}  清单里没有')
    n = sum(bool(b) for *_, b in rows) + len(extra)
    print(f'{len(specs)} 张，{n} 处不过')
    return n == 0


if __name__ == '__main__':
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_dir():
        sys.exit('用法：python sheets.py <目录>')
    sys.exit(0 if main(Path(sys.argv[1])) else 1)
