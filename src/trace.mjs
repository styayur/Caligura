import m from 'mupdf'
import {candidates} from './bridge.mjs'
import {check} from './safety.mjs'

// Trace oriented pixel edges from a licensed transparent mask. Opposite edges
// cancel, leaving outer boundaries and counters. No smoothing or new readings.
export function trace(pack,character,id){
  check(typeof character==='string'&&[...character].length===1&&typeof id==='string'&&id,'Select one occurrence')
  const entries=candidates(pack,{manual:{[character]:id}})
  const entry=entries.get(character.codePointAt(0))[0]
  check(entry.record.processing==='ink-mask','Expected a transparent ink mask')
  const image=new m.Image(entry.bytes),pix=image.toPixmap()
  try{
    const w=pix.getWidth(),h=pix.getHeight(),stride=pix.getNumberOfComponents()
    check(pix.getAlpha()&&w*h<=1000000,'Expected a bounded alpha channel')
    const data=pix.getPixels(),edges=new Map()
    const ink=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&data[(y*w+x+1)*stride-1]>=128
    let count=0
    function add(a,b){
      check(++count<=150000,'Outline complexity limit')
      if(!edges.has(a))edges.set(a,[])
      edges.get(a).push(b)
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(!ink(x,y))continue
      const a=y*(w+1)+x,b=a+1,c=b+w+1,d=c-1
      if(!ink(x,y-1))add(a,b)
      if(!ink(x+1,y))add(b,c)
      if(!ink(x,y+1))add(c,d)
      if(!ink(x-1,y))add(d,a)
    }
    check(count>0,'No ink at threshold')
    const xy=v=>v%(w+1)+' '+Math.floor(v/(w+1))
    let path='',loops=0
    for(const [start,list] of edges)while(list.length){
      let p=start
      loops++
      path+='M'+xy(p)
      do{
        const next=edges.get(p)?.pop()
        check(next!=null,'Open ink contour')
        if(next!==start&&edges.get(next)?.at(-1)-next!==next-p)path+='L'+xy(next)
        p=next
      }while(p!==start)
      path+='Z'
    }
    const report={...entry.record,changes:'Traced alpha at 128 on the source pixel grid. Verify the reading and keep attribution.',
      loops,edges:count,review:true}
    const metadata=JSON.stringify(report).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'"><metadata>'+metadata+
      '</metadata><path fill-rule="evenodd" d="'+path+'"/></svg>'
    return {bytes:new TextEncoder().encode(svg),extension:'svg',report}
  }finally{pix.destroy();image.destroy()}
}
