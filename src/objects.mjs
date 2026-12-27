import m from 'mupdf'
import {reflow} from './paragraph.mjs'
import {check,bounds} from './safety.mjs'
import {solve} from './layout.mjs'
import {textObjects} from './operators.mjs'

function clone(doc,dict){
  const copy=doc.newDictionary()
  dict.forEach((value,name)=>copy.put(name,value))
  return copy
}
function decimal(x){
  check(Number.isFinite(x)&&Math.abs(x)<1e7,'Invalid local text matrix')
  return x.toFixed(7).replace(/\.?0+$/,'')||'0'
}
const hex=id=>id.toString(16).padStart(4,'0')
const encode=s=>new TextEncoder().encode(s)

// Never subset a source resource. Build the replacement subset in an isolated
// PDF and graft only its font object with the actual input Unicode map.
function targetFont(doc,font,mapping,cmap,cff){
  if(cff){
    const ref=doc.addFont(font)
    ref.put('ToUnicode',doc.addStream(cmap(mapping),{}))
    return ref
  }
  const tmp=new m.PDFDocument()
  try{
    const F=tmp.addFont(font)
    const codes=Array.from(mapping.keys(),hex).join('')
    tmp.insertPage(-1,tmp.addPage([0,0,100,100],0,{Font:{F}},'BT /F 1 Tf <'+codes+'> Tj ET'))
    tmp.subsetFonts()
    const result=doc.graftObject(F)
    result.put('ToUnicode',doc.addStream(cmap(mapping),{}))
    return result
  }finally{tmp.destroy()}
}

function collect(page,context,report,font){
  const items=[]
  const reject=()=>{throw Error('Unsupported text paint')}
  const device=new m.Device({
    ignoreText:reject,clipText:reject,clipStrokeText:reject,strokeText:reject,
    fillText(text,ctm,space,color,alpha){
      check(alpha>0,'Invisible input text requires review')
      context.viewport=ctm
      const glyphs=solve(text,font,report,context)
      for(const g of glyphs)items.push(g)
    }
  })
  try{page.runPageContents(device,m.Matrix.identity);device.close()}
  finally{device.destroy()}
  return items
}

export function planObjects(doc,context,report,font,regions,scan,onProgress){
  const plans=[]
  let total=0
  for(let i=0;i<report.pages;i++){
    const page=doc.loadPage(i)
    try{
      context.page=i+1
      const obj=page.getObject(),res=obj.getInheritable('Resources'),content=obj.get('Contents')
      check(content.isStream()&&res.isDictionary()&&res.get('Font').isDictionary(),'Expected one stream and font resources per page')
      res.get('XObject').forEach(v=>check(v.get('Subtype').asName()==='Image','Nested form content'))
      const buf=content.readStream()
      let bytes
      try{
        check(buf.length<=8*1024**2&&(total+=buf.length)<=bounds.bytes,'Content stream budget')
        bytes=buf.asUint8Array().slice()
      }finally{buf.destroy()}
      const actualText=new TextDecoder('latin1').decode(bytes).includes('/ActualText')
      const objects=textObjects(bytes,res)
      const items=collect(page,context,report,font)
      const selected=regions?.filter(r=>r.page===i+1)
      if(selected?.length)reflow(page,items,selected,report,scan)
      if(regions){
        // Explicit composition changes only the selected text objects.
        for(const g of items)if(g.target&&!g.inRegion){
          g.face=g.original
          report.changed--
          report.kept++
          context.assigned.default--
        }
        report.missing=[]
      }
      let offset=0,index=0
      while(!res.get('Font','Caligura'+index).isNull())index++
      const name='Caligura'+index,edits=[]
      const mapping=context.mappings.get(font)
      for(const group of objects){
        const run=items.slice(offset,offset+=group.count)
        check(run.length===group.count,'Text count and stream disagree')
        if(!run.some(g=>g.face===font))continue
        check(run.every(g=>g.face===font&&!g.vertical),'Mixed source and target in one text show')
        const ops=['/'+name+' 1 Tf']
        let previous
        for(const [runIndex,g] of run.entries()){
          check(!mapping.has(g.id)||mapping.get(g.id)===g.code,'Ambiguous target character mapping')
          mapping.set(g.id,g.code)
          // PDFium drops narrow isolated spaces. Keep the exact origin with a
          // TJ adjustment in the preceding non-space glyph's text matrix.
          const pos=g.position
          if(g.code===32&&previous&&!previous[1]&&!previous[2]&&previous[0]>0&&
            previous[5]===pos[5]&&previous[3]===pos[3]){
            const prior=run[runIndex-1]
            const adjustment=1000*(Math.round(prior.target*1000)/1000-(pos[4]-previous[4])/previous[0])
            ops.pop()
            ops.push(previous.map(decimal).join(' ')+' Tm [<'+hex(prior.id)+'> '+decimal(adjustment)+' <'+hex(g.id)+'>] TJ')
          }else ops.push(pos.map(decimal).join(' ')+' Tm <'+hex(g.id)+'> Tj')
          previous=g.code===32?null:pos
        }
        if((obj.getInheritable('Rotate').asNumber()||run[0].matrix[1])&&run.length>1){
          // PDFium can reverse isolated glyph shows on rotated pages.
          // Preserve the complete logical run without changing its ink.
          if(!context.tagged&&!actualText){
            const value=run.map(g=>String.fromCodePoint(g.code)).join('').split('').map(c=>hex(c.charCodeAt(0))).join('')
            ops.splice(1,0,'/Span <</ActualText <feff'+value+'>>> BDC')
            ops.push('EMC')
          }
        }
        ops.push(group.font+' '+group.size+' Tf')
        edits.push({range:group.show,data:encode(ops.join('\n'))})
      }
      check(offset===items.length,'Unmapped PDF text')
      plans.push({edits,bytes,name})
      onProgress?.({phase:'convert',page:i+1,total:report.pages})
    }finally{page.destroy()}
  }
  return plans
}

export function applyObjects(doc,plans,font,mapping,cmap,report,cff){
  check(mapping.size>0,'No eligible text in this document')
  const ref=targetFont(doc,font,mapping,cmap,cff)
  report.objects={shows:0,untouchedBytes:0}
  for(const [i,{edits,bytes,name}] of plans.entries()){
    const page=doc.loadPage(i),buf=new m.Buffer()
    try{
      const obj=page.getObject()
      let start=0
      const keep=end=>{
        if(end>start)buf.writeBuffer(bytes.subarray(start,end))
        report.objects.untouchedBytes+=end-start
      }
      for(const {range:[a,b],data} of edits){
        keep(a)
        buf.writeBuffer(data)
        start=b
        report.objects.shows++
      }
      keep(bytes.length)
      if(!edits.length)continue
      const resources=clone(doc,obj.getInheritable('Resources'))
      const fonts=clone(doc,resources.get('Font'))
      fonts.put(name,ref)
      resources.put('Font',fonts)
      obj.put('Resources',resources)
      obj.put('Contents',doc.addStream(buf,{}))
    }finally{buf.destroy();page.destroy()}
  }
}
