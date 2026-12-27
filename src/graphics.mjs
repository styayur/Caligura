import m from 'mupdf'
import {check,openPDF} from './safety.mjs'

// Replay graphics without text. Unlike a text-box mask this also tests paths beneath letters.
export function graphics(page) {
  const [, ,w,h]=page.getBounds(), scale=Math.min(1,1200/Math.max(w,h))
  const pixels=new m.Pixmap(m.ColorSpace.DeviceRGB,[0,0,Math.ceil(w*scale),Math.ceil(h*scale)],false)
  pixels.clear(255)
  const dest=new m.DrawDevice(m.Matrix.scale(scale,scale),pixels)
  const ops=['fillPath','strokePath','clipPath','clipStrokePath','fillImage','fillImageMask','clipImageMask','popClip']
  const device=new m.Device(Object.fromEntries(ops.map(key=>[key,(...args)=>dest[key](...args)])))
  try {
    page.runPageContents(device,m.Matrix.identity)
    device.close()
    dest.close()
    return pixels.getPixels().slice()
  } finally {device.destroy();dest.destroy();pixels.destroy()}
}

export function compare(left,right,mode) {
  const a=left.glyphs, b=right.glyphs
  check(left.value===right.value && a.length===b.length && a.every((g,i)=>g.code===b[i].code),'Text, glyph order or line breaks changed')
  for (const key of ['box','links','annotations','images']) {
    check(JSON.stringify(left[key])===JSON.stringify(right[key]),'Changed page '+key)
  }
  let maxShift=0, sum=0
  for (const [i,g] of a.entries()){
    const offset=Math.hypot(...g.matrix.slice(4).map((v,j)=>v-b[i].matrix[4+j]))
    maxShift=Math.max(offset,maxShift)
    sum+=offset
  }
  check(mode!=='strict'||maxShift<=0.05,'Origin movement over 0.05 pt')
  return {maxShift,meanShift:sum/Math.max(1,a.length)}
}

export function heatmap(before,after,index=0) {
  const a=openPDF(before), b=openPDF(after)
  const p=a.loadPage(index), q=b.loadPage(index)
  const [, ,w,h]=p.getBounds(), scale=Math.min(1.75,2400/Math.max(w,h))
  const x=p.toPixmap(m.Matrix.scale(scale,scale),m.ColorSpace.DeviceRGB,false,true)
  const y=q.toPixmap(m.Matrix.scale(scale,scale),m.ColorSpace.DeviceRGB,false,true)
  try {
    check(x.getWidth()===y.getWidth() && x.getHeight()===y.getHeight(),'Different page sizes')
    const src=x.getPixels(), dest=y.getPixels()
    for(let i=0;i<dest.length;i+=3) {
      const delta=Math.max(...[0,1,2].map(k=>Math.abs(dest[i+k]-src[i+k])))
      const gray=225+Math.round(src[i]*30/255)
      dest[i]=Math.min(255,gray+delta)
      dest[i+1]=Math.max(35,gray-delta)
      dest[i+2]=Math.max(15,gray-2*delta)
    }
    return y.asPNG().slice()
  } finally { x.destroy();y.destroy();p.destroy();q.destroy();a.destroy();b.destroy() }
}
