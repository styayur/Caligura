import {check} from './safety.mjs'
import {describePage} from './scene.mjs'

const contains=(b,r)=>b[0]<=r[0]&&b[1]<=r[1]&&b[2]>=r[2]&&b[3]>=r[3]
const intersects=(a,b)=>a[2]>b[0]&&a[0]<b[2]&&a[3]>b[1]&&a[1]<b[3]
const han=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
const forbiddenStart=/^[，。？！；：、）】》」』…]/u
const forbiddenEnd=/[（【《「『]$/u

// Fixed number of baselines. Edges are legal word or CJK breaks. Cubic
// badness penalizes raggedness, with an extra cost for compressing the face.
export function breaks(chars,widths,measure,lines){
  check(chars.length<=600&&lines>=2&&lines<=24&&measure>0,'Paragraph budget')
  const sums=[0],stops=[0]
  for(const [i,c] of chars.entries()){
    sums.push(sums.at(-1)+widths[i])
    const next=chars[i+1]
    if(!next||!forbiddenEnd.test(c)&&!forbiddenStart.test(next)&&
        (c===' '||han.test(c)||han.test(next)))stops.push(i+1)
  }
  const target=Math.min(measure,sums.at(-1)/lines)
  let last=new Map([[0,{cost:0,ends:[]}]])
  let steps=0
  for(let line=1;line<=lines;line++){
    const current=new Map()
    for(const end of stops){
      if(line===lines&&end!==chars.length)continue
      for(const [start,path] of last){
        check(++steps<3000000,'Paragraph search budget')
        if(start>=end)continue
        const w=sums[end]-sums[start]
        if(w>measure/.94)continue
        const cost=path.cost+Math.abs((w-target)/measure)**3+8*Math.max(0,w/measure-1)**2
        if(cost<(current.get(end)?.cost??Infinity))current.set(end,{cost,ends:[...path.ends,end]})
      }
    }
    last=current
  }
  return last.get(chars.length)
}

export function reflow(page,items,regions,report,scan){
  const model=describePage(scan(page),regions[0].page)
  check(page.getTransform().every((n,i)=>Math.abs(n-[1,0,0,-1,0,model.box[3]][i])<.0001),
    'Paragraph composition requires an upright uncropped page')
  const claimed=new Set()
  for(const {page:number,lines,box} of regions){
    check(Array.isArray(lines)&&lines.length>=2&&lines.length<=24&&lines.every((n,i)=>Number.isInteger(n)&&
      model.lines[n]&&n===lines[0]+i&&!claimed.has(n)),'Expected consecutive unclaimed source lines')
    check(Array.isArray(box)&&box.length===4&&box.every(Number.isFinite)&&contains(model.box,box),'Invalid paragraph box')
    const group=lines.map(n=>model.lines[n])
    const baselines=group.map(l=>l.baseline[1])
    check(group.every((l,i)=>!l.role&&!l.vertical&&l.direction[0]>.999&&contains(box,l.box)&&
      (!i||baselines[i]>baselines[i-1])&&l.clusters.every(c=>!c.preserve&&c.glyphs.length===1)),
      'Protected or ambiguous paragraph')
    const obstacles=[...model.tables,...model.images,...model.links,...model.annotations,
      ...model.lines.filter(l=>!lines.includes(l.order))]
    check(!obstacles.some(o=>intersects(box,o.box))&&!model.vectors.some(v=>intersects(box,v)),
      'Paragraph intersects protected content')
    const ids=group.flatMap(l=>l.clusters.map(c=>c.glyphs[0]))
    check(ids.length&&ids.every((id,i)=>id===ids[0]+i&&items[id]?.target),'Paragraph needs complete font coverage in paint order')
    const run=ids.map(id=>items[id]),em=run[0].matrix[3]
    check(em>0&&run.every((g,i)=>!g.vertical&&g.matrix[0]===em&&!g.matrix[1]&&!g.matrix[2]&&g.matrix[3]===em&&
      g.original.pointer===run[0].original.pointer&&Math.abs(g.matrix[4]-model.glyphs[ids[i]].matrix[4])<.001&&
      Math.abs(model.box[3]-g.matrix[5]-model.glyphs[ids[i]].matrix[5])<.001),
      'Mixed or transformed paragraph')
    for(const g of run)g.inRegion=true
    const chars=run.map(g=>String.fromCodePoint(g.code)),widths=run.map(g=>g.target*em)
    let n=0
    const sourceEnds=group.map(l=>n+=l.clusters.length)
    check(sourceEnds.slice(0,-1).every(end=>chars[end-1]===' '||han.test(chars[end-1])||han.test(chars[end])),
      'Source line break has no recoverable word separator')
    const measure=box[2]-box[0]
    const plan=breaks(chars,widths,measure,lines.length)
    check(plan,'No legal paragraph layout within the approved region')
    let start=0
    const expected=[],scales=[]
    for(const [i,end] of plan.ends.entries()){
      const w=widths.slice(start,end).reduce((a,b)=>a+b,0)
      const scale=Math.min(1,measure/w)
      scales.push(scale)
      let x=box[0]
      for(let j=start;j<end;j++){
        const g=run[j]
        g.position=[em*scale*g.fit,0,0,em,x,model.box[3]-baselines[i]]
        x+=scale*widths[j]
      }
      expected.push(chars.slice(start,end).join(''))
      start=end
    }
    for(const id of lines)claimed.add(id)
    report.paragraphs.push({page:number,lines,box,sourceEnds,ends:plan.ends,badness:plan.cost,scales,expected,firstGlyph:ids[0]})
  }
}

export function confirmParagraphs(left,right,regions){
  const expected=left.value.split('\n')
  for(const r of regions){
    for(const [i,line] of r.lines.entries())expected[line]=r.expected[i]
    for(const glyph of right.glyphs.slice(r.firstGlyph,r.firstGlyph+r.ends.at(-1))){
      if(glyph.code!==32)check(contains(r.box,glyph.box),'Paragraph ink exceeds approved box')
    }
    delete r.expected
  }
  check(expected.join('\n')===right.value,'Unexpected paragraph break or Unicode change')
  return expected.join('\n')
}
