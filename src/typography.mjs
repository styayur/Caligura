import m from 'mupdf'
import {check,readFont} from './safety.mjs'
import {ink} from './fidelity.mjs'

const scripts={han:/\p{Script=Han}/u,kana:/[\p{Script=Hiragana}\p{Script=Katakana}]/u,
  hangul:/\p{Script=Hangul}/u,latin:/\p{Script=Latin}/u,punctuation:/\p{P}/u}
export const templates={
  mixed:[{script:'kana',use:['japanese']},{script:'hangul',use:['korean']},{script:'latin',use:['serif']}],
  headings:[{minSize:18,use:['default']},{script:'latin',use:['serif']}]
}
export function prepare(options,primary,doc){
  const faces=new Map(), mappings=new Map(),assigned={}
  function add(face,key){
    faces.set(key,face)
    mappings.set(face,new Map())
    assigned[key]=0
  }
  if(primary)add(primary,'default')
  const extras=Object.entries(options.fonts??{})
  check(extras.length<=6 && extras.reduce((n,[,bytes])=>n+bytes.length,0)<=48*1024**2,'Font budget exceeded')
  for(const [key,bytes] of extras){
    check(/^[a-z][a-z0-9_]{0,22}$/.test(key)&&!faces.has(key),'Duplicate font key')
    add(readFont(bytes,'Caligura_'+key),key)
  }
  const rules=options.rules??[]
  check(Array.isArray(rules) && rules.length<=50,'Invalid rules')
  for(const r of rules){
    check(Object.keys(r).every(k=>['page','source','minSize','maxSize','script','box','use'].includes(k)) &&
      (r.script==null||Object.hasOwn(scripts,r.script)) && Array.isArray(r.use) && r.use.length>0 &&
      r.use.every(name=>faces.has(name)) && (!r.box||r.box.length===4&&r.box.every(Number.isFinite)),
      'Unknown font, script or region rule')
  }
  const cache=new Map()
  const scales=new Map()
  // Shared source faces get the same conservative vertical scale across pages.
  if(options.optical)for(let i=0;i<doc.countPages();i++){
    const page=doc.loadPage(i), t=page.toStructuredText('')
    let previous,first=true
    t.walk({beginTextBlock(){previous=null},beginLine(){first=true},onChar(c,origin,f,size){
      if(!first)return
      first=false
      const name=f.getName()
      if(previous && Math.abs(previous.x-origin[0])<=size && previous.name===name && origin[1]>previous.y){
        const gap=(origin[1]-previous.y)/size
        scales.set(name,Math.min(scales.get(name)??1,Math.max(0.9,gap*0.94)))
      }
      previous={name,x:origin[0],y:origin[1]}
    }})
    t.destroy()
    page.destroy()
  }
  const counts=new Map()
  function choose(item,context){
    const {code,matrix,original,width}=item
    const c=String.fromCodePoint(code)
    const [, ,u,v,x,y]=m.Matrix.concat(matrix,context.viewport)
    const size=Math.hypot(u,v)
    const rule=rules.find(r=>(!r.page||r.page===context.page)&&(!r.script||scripts[r.script].test(c))&&
      (!r.source||original.getName()===r.source)&&size>=(r.minSize??0)&&size<=(r.maxSize??Infinity)&&
      (!r.box||x>=r.box[0]&&x<=r.box[2]&&y>=r.box[1]&&y<=r.box[3]))
    let best=Infinity,selected
    for(const key of rule?.use??['default']){
      const face=faces.get(key)
      const gid=face?.encodeCharacter(code)
      if(!gid)continue
      const advance=face.advanceGlyph(gid)
      if(!advance)continue
      let cost=0,fit=1
      if(options.optical||rule?.use.length>1){
        const box=ink(cache,face,gid,code,m.Matrix.identity)
        const [l,b,r,t]=box
        cost=Math.abs(advance-width)+Math.max(0,r-advance,-l)*2+Math.abs(t+b-.6)*.2
        fit=Math.min(1,Math.max(.89,advance/Math.max(advance,r)))
      }
      if(cost<best){
        best=cost
        selected={face,key,fit,height:scales.get(original.getName())??1}
      }
    }
    if(rule)counts.set(rules.indexOf(rule),(counts.get(rules.indexOf(rule))??0)+1)
    return selected
  }
  return {faces,mappings,assigned,choose,counts,scales,hasCff:extras.some(([,b])=>b[0]===79)}
}
