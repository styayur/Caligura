"""Optional scan geometry stage. Input is a bounded RGB PNG rendered locally by MuPDF."""
import json
import math
import os
import struct
import sys
os.environ['OPENCV_IO_MAX_IMAGE_PIXELS']='16000000'
import cv2 as cv
import numpy as np

cv.setNumThreads(1)

def angle(image):
    h,w=image.shape[:2]
    ratio=min(1,1000/max(h,w))
    gray=cv.cvtColor(cv.resize(image,None,fx=ratio,fy=ratio),cv.COLOR_BGR2GRAY)
    mask=cv.threshold(gray,0,255,cv.THRESH_BINARY_INV+cv.THRESH_OTSU)[1]
    y,x=np.nonzero(mask)
    if len(x)<100:
        return 0.,0.
    step=max(1,len(x)//100000)
    x,y=x[::step],y[::step]
    def score(a):
        rad=math.radians(a)
        yy=np.rint(math.cos(rad)*y-math.sin(rad)*x).astype(int)
        rows=np.bincount(yy-yy.min()).astype(float)
        return np.sum(rows**2)
    coarse=max(np.arange(-7,7.01,.25),key=score)
    best=max(np.arange(coarse-.25,coarse+.26,.05),key=score)
    gain=score(best)/max(score(0),1)-1
    return (round(float(best),3) if gain>.035 and abs(best)<7 else 0.),round(float(gain),4)

def rectify(image,corners=None):
    h,w=image.shape[:2]
    tilt,gain=0.,None
    if corners is not None:
        p=np.asarray(corners,dtype=np.float32)
        if (p.shape!=(4,2) or not np.isfinite(p).all() or np.any(p<0)
            or np.any(p>=[w,h]) or not cv.isContourConvex(p)
            or cv.contourArea(p,oriented=True)<w*h*.15):
            raise ValueError('Expected four clockwise page corners starting at top left')
        out=np.array([[0,0],[w-1,0],[w-1,h-1],[0,h-1]],np.float32)
        matrix=cv.getPerspectiveTransform(p,out)
    else:
        tilt,gain=angle(image)
        rotation=cv.getRotationMatrix2D((w*.5,h*.5),tilt,1.)
        matrix=np.vstack((rotation,[0.,0.,1.]))
        p=np.array([[0,0],[w,0],[w,h],[0,h]],np.float32)
        projected=cv.perspectiveTransform(p[None],matrix)[0]
        matrix[:2,2]-=projected.min(axis=0)
        w,h=map(math.ceil,projected.max(axis=0)-projected.min(axis=0))
    if w*h>16000000 or max(w,h)>10000:
        raise ValueError('Corrected image too large')
    copy=cv.warpPerspective(image,matrix,(w,h),borderValue=(255,255,255))
    return copy,dict(width=w,height=h,sourceToCopy=matrix.tolist(),copyToSource=np.linalg.inv(matrix).tolist(),
                     angle=tilt,projectionGain=gain,perspective=corners is not None,reviewRequired=True)

if __name__=='__main__':
    raw=sys.stdin.buffer.read(48*1024**2+1)
    if len(raw)>48*1024**2 or raw[:8]!=b'\x89PNG\r\n\x1a\n':
        raise ValueError('Expected bounded PNG')
    w,h=struct.unpack('>II',raw[16:24])
    if w*h>16000000 or max(w,h)>10000:
        raise ValueError('Scan too large')
    image=cv.imdecode(np.frombuffer(raw,np.uint8),cv.IMREAD_COLOR)
    result,receipt=rectify(image,json.loads(sys.argv[1]))
    ok,data=cv.imencode('.png',result)
    if not ok:
        raise ValueError('Image encoding failed')
    sys.stdout.buffer.write(data)
    print(json.dumps(receipt,allow_nan=False),file=sys.stderr)
