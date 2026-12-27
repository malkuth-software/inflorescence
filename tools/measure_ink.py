"""Summarize the embedded Bay atlas into projected optical moments."""
import base64, io, json
from pathlib import Path
from PIL import Image
import numpy as np
data=json.loads(Path('detail.js').read_text().split('=',1)[1].strip().rstrip(';'))
moments={}
for name,(x,y,w,h,png) in data.items():
    if name=='paper':continue
    pix=np.asarray(Image.open(io.BytesIO(base64.b64decode(png))).convert('RGBA'),float)/255
    alpha=pix[:,:,3]
    area=alpha.mean()*w*h
    alpha/=alpha.sum()
    rgb=pix[:,:,:3]
    mean=(alpha[:,:,None]*rgb).sum(axis=(0,1))
    linear=np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    lum=(alpha*(linear @ np.array([.2126,.7152,.0722]))).sum()
    yy,xx=np.indices(alpha.shape)
    v=[area,lum,*mean,(alpha*(x+(xx+.5)*w/alpha.shape[1])).sum(),(alpha*(y+(yy+.5)*h/alpha.shape[0])).sum()]
    moments[name]=[round(float(a),5) for a in v]
Path('moments.js').write_text('const moments='+json.dumps(moments,separators=(',',':'))+';\n')
