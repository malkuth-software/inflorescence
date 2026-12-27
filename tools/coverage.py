"""Measure premultiplied ink and coverage by spatial bin for the repeat solver."""
import base64, io, json
from pathlib import Path
from PIL import Image
import numpy as np

data = json.loads(Path('detail.js').read_text().split('=', 1)[1].strip().rstrip(';'))
samples = {}
for name, (x, y, w, h, png) in data.items():
    pixels = np.asarray(Image.open(io.BytesIO(base64.b64decode(png))).convert('RGBA'), float)
    pixels[:, :, :3] *= pixels[:, :, 3:] / 255
    rows, cols = pixels.shape[:2]
    bins = 152 if name == 'paper' else 24
    ty = np.arange(rows) * bins // rows
    tx = np.arange(cols) * bins // cols
    index = (ty[:, None] * bins + tx).ravel()
    count = np.bincount(index)
    assert count.min() > 0
    channels = [np.bincount(index, c.ravel()) / count for c in pixels.transpose(2, 0, 1)]
    packed = np.rint(np.stack(channels, -1)).astype('uint8')
    samples[name] = [x, y, w, h, base64.b64encode(packed).decode()]
Path('coverage.js').write_text('const pigmentBins=' + json.dumps(samples, separators=(',', ':')) + ';\n')
