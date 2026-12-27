import {check,bounds} from './safety.mjs'

const segmenter=new Intl.Segmenter('und',{granularity:'grapheme'})
export function graphemes(text){
  return Array.from(segmenter.segment(text),g=>g.segment)
}

// Contextual joining, reordered marks, presentation forms and variation sequences
// need an intact source run. Never guess a Unicode expansion from the glyph ID.
export function contextual(text){
  return /[\p{M}\p{Cf}\p{Emoji_Modifier}\u0590-\u0fff\u1000-\u109f\u1780-\u17ff\ufb00-\ufdff\ufe70-\ufeff]|\p{Regional_Indicator}/u.test(text)
}

const union=boxes=>boxes.reduce(([a,b,c,d],[e,f,g,h])=>
  [Math.min(a,e),Math.min(b,f),Math.max(c,g),Math.max(d,h)])
const key=(c,x,y)=>[c,Math.round(x*32),Math.round(y*32)].join('/')
function classify(page) {
  const {lines,box,tables}=page
  const sizes=lines.flatMap(l=>l.chars.map(c=>c.size)).sort((a,b)=>a-b)
  const normal=sizes[Math.floor(sizes.length/2)]||1
  const cells=new Set(tables.flatMap(t=>t.lines))
  for(const l of lines){
    const size=l.chars[0]?.size||0
    const y=(l.box[1]+l.box[3])/(2*box[3])
    const text=l.chars.map(c=>c.value).join('')
    l.role=l.kind??(cells.has(l.order)?'table':size>=normal*1.3?'heading':
      y<.1&&size<=normal?'header':y>.895&&size<=normal?'footer':
      y>.65&&size<normal&&/^\s*(?:\d+|[*†‡])/u.test(text)?'footnote':null)
    l.evidence=l.role?'inferred':'unknown'
  }
  // Recursively split at a whitespace gutter. Full-width headings delimit zones.
  const order=[]
  function columns(group,depth=0){
    if(!group.length)return
    const sorted=group.slice().sort((a,b)=>a.box[0]-b.box[0])
    let end=-Infinity,cut=0,space=normal*1.5
    for(const [i,line] of sorted.entries()){
      const gap=line.box[0]-end
      if(i && gap>space){space=gap;cut=i}
      end=Math.max(end,line.box[2])
    }
    if(cut && depth<4){
      columns(sorted.slice(0,cut),depth+1)
      columns(sorted.slice(cut),depth+1)
    }else{
      const index=page.columns.length
      const ids=group.map(l=>l.order)
      page.columns.push({box:union(group.map(l=>l.box)),lines:ids,evidence:'inferred'})
      for(const l of group)l.column=index
      order.push(...ids)
    }
  }
  page.columns=[]
  let group=[]
  const sorted=lines.slice().sort((a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0])
  if(sorted.some(l=>l.vertical||l.direction[0]<.99)){
    page.readingOrder=lines.map(l=>l.order)
    page.orderEvidence='unknown'
    return
  }
  for(const l of sorted){
    if(['header','footer','table','footnote'].includes(l.role)||
        l.box[2]-l.box[0]>box[2]*.58 || l.role==='heading'&&l.chars[0].size>=normal*1.65){
      columns(group)
      group=[]
      order.push(l.order)
    }else group.push(l)
  }
  columns(group)
  page.readingOrder=order
  page.orderEvidence='inferred'
}

export function describePage(page,number){
  page.id='p'+number
  const byOrigin=new Map()
  const fontIndex=new Map()
  for(const f of page.fonts){
    const name=f.baseFont.replace(/^[A-Z]{6}\+/,'')
    if(!fontIndex.has(name))fontIndex.set(name,[])
    fontIndex.get(name).push(f.resource)
  }
  for(const [i,g] of page.glyphs.entries()){
    const candidates=fontIndex.get(g.font.replace(/^[A-Z]{6}\+/,''))??[]
    g.resource=candidates.length===1?candidates[0]:null
    g.fontEvidence=g.resource?'inferred':'unknown'
    const k=key(g.code,g.matrix[4],g.matrix[5])
    if(!byOrigin.has(k))byOrigin.set(k,[])
    byOrigin.get(k).push(i)
    g.id=page.id+'.g'+i
  }
  classify(page)
  for(const [i,l] of page.lines.entries()){
    l.id=page.id+'.l'+i
    let cursor=0
    l.clusters=graphemes(l.chars.map(c=>c.value).join('')).map((value,j)=>{
      const chars=l.chars.slice(cursor,cursor+Array.from(value).length)
      cursor+=chars.length
      const refs=chars.map(c=>byOrigin.get(key(c.value.codePointAt(0),...c.origin)))
      const known=refs.every(r=>r?.length===1)
      const box=union(chars.map(({quad:q})=>[Math.min(q[0],q[2],q[4],q[6]),Math.min(q[1],q[3],q[5],q[7]),
        Math.max(q[0],q[2],q[4],q[6]),Math.max(q[1],q[3],q[5],q[7])]))
      return {id:l.id+'.c'+j,value,box,glyphs:known?refs.flat():[],evidence:known?'observed':'unknown',
        preserve:contextual(value)||chars.length>1}
    })
  }
  return page
}

export function validateScene(ir){
  if(ir?.schema===2&&ir.profile==='semantic'){
    check(ir.geometry===null&&ir.orderEvidence==='unknown'&&Array.isArray(ir.parts)&&ir.parts.length<=1500,'Invalid semantic scene')
    for(const part of ir.parts){
      check(typeof part.source==='string'&&Array.isArray(part.nodes),'Invalid source part')
      for(const [i,n] of part.nodes.entries()){
        check(typeof n.kind==='string'&&(n.parent===null||Number.isInteger(n.parent)&&n.parent>=0&&n.parent<i)&&
          (n.kind!=='characters'||typeof n.value==='string'),'Invalid semantic node')
      }
    }
    return ir
  }
  const rect=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]<=b[2]&&b[1]<=b[3]
  check(ir?.schema===2 && ir.units==='pt' && ir.origin==='top-left' && Array.isArray(ir.pages)
    && ir.pages.length>0 && ir.pages.length<=bounds.pages,'Invalid document scene')
  let count=0
  for(const [index,p] of ir.pages.entries()){
    check(p.id==='p'+(index+1)&&rect(p.box)&&Array.isArray(p.lines)&&Array.isArray(p.glyphs)&&
      (count+=p.glyphs.length)<=bounds.glyphs,'Invalid scene page')
    const valid=i=>Number.isInteger(i)&&i>=0&&i<p.lines.length
    check(p.readingOrder.length===p.lines.length&&new Set(p.readingOrder).size===p.lines.length&&
      p.readingOrder.every(valid),'Invalid reading order')
    for(const [i,g] of p.glyphs.entries())check(g.id===p.id+'.g'+i&&rect(g.box)&&g.matrix.length===6&&
      g.matrix.every(Number.isFinite)&&Number.isInteger(g.code)&&g.code>=0&&g.code<=0x10ffff,'Invalid scene glyph')
    for(const [i,line] of p.lines.entries()){
      const value=line.chars.map(c=>c.value).join('')
      check(line.id===p.id+'.l'+i&&rect(line.box)&&line.order===i&&line.clusters.map(c=>c.value).join('')===value,
        'Invalid scene line')
      const parts=graphemes(value)
      check(parts.length===line.clusters.length,'Invalid grapheme count')
      for(const [j,c] of line.clusters.entries())check(c.id===line.id+'.c'+j&&rect(c.box)&&c.value===parts[j]&&
        (c.evidence==='unknown'?!c.glyphs.length:c.evidence==='observed'&&c.glyphs.every(k=>Number.isInteger(k)&&p.glyphs[k])&&
          c.glyphs.map(k=>String.fromCodePoint(p.glyphs[k].code)).join('')===c.value),'Invalid grapheme mapping')
    }
    check(p.value===p.lines.map(l=>l.clusters.map(c=>c.value).join('')).join('\n'),'Scene text mismatch')
    for(const r of [...p.paragraphs,...p.tables,...p.columns])check(rect(r.box)&&r.lines.every(valid),'Invalid scene region')
    for(const r of [...p.images,...p.annotations,...p.links])check(rect(r.box),'Invalid scene object')
    check(p.vectors.every(rect)&&p.formulas.every(valid),'Invalid scene geometry')
    const objects={glyph:p.glyphs,vector:p.vectors,image:p.paintedImages}
    for(const item of p.paint)check(Object.hasOwn(objects,item.type)&&Number.isInteger(item.index)&&
      objects[item.type][item.index]&&(item.layer===null||Number.isInteger(item.layer)&&p.layers[item.layer]),'Invalid paint reference')
  }
  return ir
}
