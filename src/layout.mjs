import {contextual,graphemes} from './scene.mjs'
import {check,bounds} from './safety.mjs'

// Segment by baseline, transform and a discontinuity in advance (e.g. a new column).
function sameRun(a,b){
  const x=a.matrix,y=b.matrix
  if(x[1] || x[2] || x[0]<=0 || a.vertical || b.vertical || a.original!==b.original) return false
  const width=x[0]*a.width
  return y[0]===x[0] && y[3]===x[3] && y[1]===x[1] && y[2]===x[2] &&
    Math.abs(y[5]-x[5])<0.001 && y[4]>x[4] && Math.abs(y[4]-x[4]-width)<x[0]*0.18
}

function solveRun(run, font, report, context) {
  const value=run.map(g=>String.fromCodePoint(g.code)).join('')
  const protect=run.some(g=>g.retain) || /[=∫∑√±≤≥≈×÷∂∞∇]|\p{Sm}/u.test(value) || /math|symbol|cmsy|cmmi|mono|courier|consolas/i.test(run[0].original.getName())
  let natural=0, eligible=true
  for(const item of run){
    const {original,matrix,gid,code,vertical,width}=item
    const crops=context.choices?.get(code)??[]
    const crop=crops.reduce((best,c)=>!best||Math.abs(c.aspect-width)<Math.abs(best.aspect-width)?c:best,null)
    if (context.choices && !protect && !vertical && width>0 && (crop || context.fallback!=='digital')) {
      eligible=false
      if(crop) {
        report.changed++
        report.crops++
        if(!report.sources.some(s=>s.id===crop.record.id))report.sources.push(structuredClone(crop.record))
      }else{
        check(context.fallback!=='error'||!String.fromCodePoint(code).trim(),'Incomplete glyph pack coverage')
        if(String.fromCodePoint(code).trim() && !report.missing.includes(code))report.missing.push(code)
        report.kept++
      }
      Object.assign(item,{face:original,position:matrix,id:gid,crop})
      continue
    }
    const choice=context.choose(item,context)
    const face=choice?.face
    const id=face?.encodeCharacter(code)??0
    const target=id && face.advanceGlyph(id)
    const punctuation=vertical && /\p{P}/u.test(String.fromCodePoint(code))
    if (protect || punctuation || !target || width<=0 || code<32){
      eligible=false
      if(protect||punctuation)report.protected++
      else if(!id && !report.missing.includes(code))report.missing.push(code)
      report.kept++
      Object.assign(item,{face:original,position:matrix,id:gid})
      continue
    }
    report.changed++
    natural+=target
    context.assigned[choice.key]++
    const scale=vertical?Math.min(1,width/target):width/target*choice.fit
    const position=[matrix[0]*scale,matrix[1]*scale,matrix[2]*choice.height,matrix[3]*choice.height,...matrix.slice(4)]
    Object.assign(item,{face,position,id,target,fit:choice.fit})
  }
  if (!eligible || report.mode==='strict' || run.length<2) return
  const first=run[0].matrix,last=run.at(-1)
  const extent=last.matrix[4]-first[4]+last.width*last.matrix[0]
  const factor=extent/natural
  // Recompose redistributes the entire line using proportional target advances.
  // Adaptive bounds every displacement and blends with the original positions.
  let x=first[4]
  for (let i=0;i<run.length;i++) {
    const item=run[i]
    const shift=x-item.matrix[4]
    const delta=report.mode==='adaptive'?Math.max(-first[0]*0.12,Math.min(first[0]*0.12,shift*0.4)):shift
    item.position[4]+=delta
    x+=factor*item.target
  }
  for (const [i,item] of run.entries()) {
    const end=run[i+1]?.position[4]??first[4]+extent
    check(end>item.position[4],'Text has no available advance')
    item.position[0]=(end-item.position[4])/item.target*item.fit
  }
}

export function solve(text,font,report,context) {
  const items=[]
  text.walk({showGlyph(original,matrix,gid,code,vertical){
    check(report.changed+report.kept+items.length<bounds.glyphs,'Glyph limit exceeded')
    check(gid>=0 && code>=0 && code!==0xfffd,'Ambiguous Unicode mapping')
    items.push({original,matrix,gid,code,vertical,width:original.advanceGlyph(gid)})
  }})
  const string=items.map(g=>String.fromCodePoint(g.code)).join('')
  if(contextual(string)){
    let cursor=0
    for(const cluster of graphemes(string)){
      const n=Array.from(cluster).length
      if(n>1||contextual(cluster)){
        report.contextual=(report.contextual??0)+1
        for(let i=cursor;i<cursor+n;i++)items[i].retain=true
      }
      cursor+=n
    }
  }
  for(let i=0,j;i<items.length;i=j){
    j=i+1
    while(j<items.length && sameRun(items[j-1],items[j]))j++
    solveRun(items.slice(i,j),font,report,context)
  }
  return items
}
