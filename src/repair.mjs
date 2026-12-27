import m from 'mupdf'
import {check} from './safety.mjs'

// Preserve observed paper. Interpolate only dark ink from the first plausible
// samples on either side, with short distances receiving more weight.
export function repairPatch(pix,box,background){
  const [x,y,w,h]=box,W=pix.getWidth()
  check(w*h<=1000000,'Repair patch budget')
  const old=pix.getPixels(),mask=new Uint8Array(w*h)
  const paper=background.split(' ').reduce((sum,n)=>sum+255*Number(n),0)
  let filled=0
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const p=((y+j)*W+x+i)*3
    if(old[p]+old[p+1]+old[p+2]<paper-78){
      mask[j*w+i]=1
      filled++
    }
  }
  check(filled<w*h*.65,'Too little visible paper for local repair')
  const sums=new Float32Array(w*h*4)
  for(const vertical of [false,true])for(const direction of [-1,1]){
    const width=vertical?h:w,height=vertical?w:h
    for(let r=0;r<height;r++){
      let last=direction===1?-1:width
      for(let s=0;s<width;s++){
        const a=direction===1?s:width-s-1,k=vertical?a*w+r:r*w+a
        if(!mask[k]){last=a;continue}
        const src=3*((y+(vertical?last:r))*W+x+(vertical?r:last))
        const weight=1/Math.abs(a-last)
        for(let c=0;c<3;c++)sums[4*k+c]+=weight*old[src+c]
        sums[4*k+3]+=weight
      }
    }
  }
  const result=new m.Pixmap(m.ColorSpace.DeviceRGB,[0,0,w,h],false)
  const data=result.getPixels()
  // WASM memory can grow on allocation. Refresh the view after making the patch.
  const input=pix.getPixels()
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=j*w+i,p=3*((y+j)*W+x+i)
    for(let c=0;c<3;c++)data[3*k+c]=mask[k]?Math.round(sums[4*k+c]/sums[4*k+3]):input[p+c]
  }
  return {result,filled}
}
