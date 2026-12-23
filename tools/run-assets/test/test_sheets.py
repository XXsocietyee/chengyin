import sys, tempfile, unittest
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sheets


class Look(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.addCleanup(self.t.cleanup)
        self.root = Path(self.t.name)

    def make(self, s, filled=None, size=None):
        rows = -(-s['frames'] // s['cols'])
        im = Image.new('RGBA', size or (s['cols'] * s['w'], rows * s['h']))
        for i in range(s['frames'] if filled is None else filled):
            x, y = i % s['cols'] * s['w'], i // s['cols'] * s['h']
            im.paste((200, 80, 60, 255), (x + 5, y + 5, x + 40, y + 40))
        im.save(self.root / s['file'], lossless=True, method=0)
        return sheets.look(self.root, s)

    def spec(self, frames=14, w=240, h=254, cols=8):
        return {'file': 'a.webp', 'frames': frames, 'w': w, 'h': h, 'cols': cols}

    def test_ok(self):
        size, mem, bad = self.make(self.spec())
        self.assertEqual((size, mem, bad), ((1920, 508), 1920 * 508 * 4, []))

    def test_missing(self):
        self.assertEqual(sheets.look(self.root, self.spec())[2], ['没有这张图'])

    def test_broken(self):
        (self.root / 'a.webp').write_bytes(b'x')
        self.assertIn('打不开', sheets.look(self.root, self.spec())[2][0])

    def test_size(self):
        self.assertIn('尺寸', self.make(self.spec(), size=(1920, 500))[2][0])

    def test_frames(self):
        self.assertIn('13 个', self.make(self.spec(), filled=13)[2][0])
        self.assertIn('15 个', self.make(self.spec(), filled=15)[2][0])

    def test_memory(self):
        self.assertEqual(self.make(self.spec(32, 360, 381))[2], ['解开后 16.7 MB，超过 12 MB'])

    def test_side(self):
        self.assertIn('有一边超过 4096', self.make(self.spec(2, 2100, 10, 2))[2])


if __name__ == '__main__':
    unittest.main()
