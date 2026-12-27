import m from 'mupdf'
import {confirmParagraphs} from './paragraph.mjs'
import {planObjects,applyObjects} from './objects.mjs'
import {describePage,validateScene} from './scene.mjs'
export {graphemes,validateScene} from './scene.mjs'
import { bounds, check, openPDF, readFont } from './safety.mjs'
import { solve } from './layout.mjs'
import {structure,risks} from './fidelity.mjs'
import {graphics,compare} from './graphics.mjs'
import {candidates} from './bridge.mjs'
import {placeCrops} from './crops.mjs'
import {prepare} from './typography.mjs'
export {trace} from './trace.mjs'
export {templates} from './typography.mjs'
export {calligraV1,loadPack,preflight} from './bridge.mjs'
export {recognize,redraw} from './scan.mjs'
export {heatmap} from './graphics.mjs'

export const version = '0.15.0'
const forwarded = ['fillPath','strokePath','clipPath','clipStrokePath','fillImage','fillImageMask','clipImageMask','popClip']
const unsupported = ['beginMask','beginTile','beginLayer','fillShade','clipText','clipStrokeText','strokeText']

function boxOf(page) {
  const b = page.getBounds()
  check(b.every(Number.isFinite) && b[2] > 0 && b[3] > 0 && Math.max(...b) <= 14400, 'Invalid page size')
  return b
}

function scan(page) {
  const text = page.toStructuredText('preserve-whitespace,preserve-ligatures,preserve-images')
  const lines = [], images = []
  text.walk({
    beginLine(box, vertical, direction) { lines.push({box,vertical,direction,chars:[]}) },
    onChar(value, origin, face, size, quad, color) {
      lines.at(-1).chars.push({value, origin, font:face.getName(), size, quad, color})
    },
    onImageBlock(box, transform) { images.push({box,transform}) }
  })
  const value = lines.map(line=>line.chars.map(char=>char.value).join('')).join('\n')
  text.destroy()
  return {box:boxOf(page), lines, images, value, ...structure(page,lines,images)}
}

export function inspect(bytes) {
  const doc = openPDF(bytes), pages = []
  let count = 0
  try {
    for (let i=0; i<doc.countPages(); i++) {
      const page = doc.loadPage(i)
      const ir = scan(page)
      count += ir.value.length
      check(count < bounds.glyphs, 'Text budget exceeded')
      pages.push(ir)
      page.destroy()
    }
    return {schema:1, pages}
  } finally { doc.destroy() }
}

export function scene(bytes){
  const {pages}=inspect(bytes)
  return validateScene({schema:2,profile:'spatial',units:'pt',origin:'top-left',pages:pages.map((p,i)=>describePage(p,i+1))})
}
export function scenePage(bytes,index=0){
  const doc=openPDF(bytes)
  try{
    check(Number.isInteger(index)&&index>=0&&index<doc.countPages(),'Invalid page index')
    const page=doc.loadPage(index)
    try{return describePage(scan(page),index+1)}finally{page.destroy()}
  }finally{doc.destroy()}
}

// Render only page contents. Links, annotations and page dictionaries stay in the source document.
function rewrite(page, writer, font, report, context,crops) {
  const box = boxOf(page)
  const dest = writer.beginPage(box)
  const callbacks = {}
  for (const key of forwarded) callbacks[key] = (...args) => dest[key](...args)
  for (const key of unsupported) callbacks[key] = () => { throw new Error('Unsupported drawing operation: ' + key) }
  callbacks.beginGroup = (area,space,isolated,knockout,blend,alpha) => {
    check(blend === 'Normal' && alpha === 1 && !knockout, 'Unsupported transparency')
  }
  callbacks.ignoreText = () => { throw new Error('Hidden text layer needs review') }
  callbacks.fillText = (text, ctm, ...paint) => {
    check(paint[2]>0,'Invisible input text requires review')
    context.viewport=m.Matrix.concat(m.Matrix.concat(ctm,[1,0,0,-1,0,box[3]]),page.getTransform())
    let result = new m.Text(), active=false
    const flush=()=>{
      if(active)dest.fillText(result,ctm,...paint)
      result.destroy()
      active=false
    }
    let prev
    for(const {face,position,id,code,vertical,crop,width} of solve(text,font,report,context)) {
      context.glyphIndex++
      if(crop){
        const origin=m.Matrix.concat(position,context.viewport).slice(4)
        report.placements.push({page:context.page,sourceGlyph:context.glyphIndex,code,origin,id:crop.record.id})
        flush()
        const layer=new m.Text()
        layer.showGlyph(face,position,id,code,vertical)
        dest.fillText(layer,ctm,paint[0],paint[1],0)
        layer.destroy()
        const h=Math.min(1,width/crop.aspect),w=h*crop.aspect
        const trm=m.Matrix.concat(position,ctm)
        const pdf=m.Matrix.concat(trm,[1,0,0,-1,0,box[3]])
        crops.push({entry:crop,matrix:m.Matrix.concat([w,0,0,h,(width-w)/2,0.35-h/2],pdf)})
        result=new m.Text()
        prev=null
        continue
      }
      const mapping=context.mappings.get(face)
      if (mapping) {
        check(!mapping.has(id) || mapping.get(id)===code,'Ambiguous target character mapping')
        mapping.set(id,code)
      }
      // PDFium may elide a space isolated in its own text operator.
      // Keep a single space with the preceding run without accumulating TJ rounding.
      if (code===32 && face===font && prev && prev[5]===position[5] &&
          !prev[1] && !prev[2] && prev[3]===position[3]) {
        position.splice(0,4,...prev.slice(0,4))
      }
      prev = code!==32 && face===font ? position : null
      // Input matrices already contain vertical-origin offsets and orientation.
      result.showGlyph(face,position,id,code,0)
      active=true
    }
    flush()
  }
  const device = new m.Device(callbacks)
  try {
    // Cancel page rotation/crop, then cancel the PDF writer's downward Y axis.
    const map = m.Matrix.concat(m.Matrix.invert(page.getTransform()), [1,0,0,-1,0,box[3]])
    page.runPageContents(device, map)
    device.close()
    writer.endPage()
  } finally { device.destroy(); dest.destroy() }
}

// Several Unicode values can point at the same glyph (e.g. space and NBSP).
// Map each used glyph to the actual input character, never a reverse-cmap guess.
function unicodeMap(mapping) {
  const hex = value => value.toString(16).padStart(4,'0')
  const entries = Array.from(mapping,([id,cp])=>{
    const units = String.fromCodePoint(cp).split('').map(c=>hex(c.charCodeAt(0))).join('')
    return '<'+hex(id)+'> <'+units+'>'
  })
  const parts = ['/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Caligura-UCS def /CMapType 2 def',
    '1 begincodespacerange <0000> <ffff> endcodespacerange']
  for(let i=0;i<entries.length;i+=100){
    const block=entries.slice(i,i+100)
    parts.push(block.length+' beginbfchar',...block,'endbfchar')
  }
  return parts.concat('endcmap CMapName currentdict /CMap defineresource pop end end').join('\n')
}

export function convert(bytes, options) {
  check(['strict','adaptive','recompose'].includes(options.mode??'strict'), 'Unsupported conversion mode')
  check(['auto','object','replay'].includes(options.engine??'auto'),'Unknown PDF engine')
  const context={choices:options.pack?candidates(options.pack,options.policy):null,fallback:options.fallback??'keep'}
  check(['keep','digital','error'].includes(context.fallback),'Unsupported fallback')
  const font = options.pack && context.fallback!=='digital'?null:readFont(options.font)
  const doc = openPDF(bytes)
  try{Object.assign(context,prepare(options,font,doc))}
  catch(error){doc.destroy();font?.destroy();throw error}
  const report = {version, pages:doc.countPages(), changed:0, kept:0, protected:0, missing:[], mode:options.mode??'strict', fidelity:[]}
  const overlays=[]
  const engine=options.engine??'auto'
  const root=doc.getTrailer().get('Root')
  const tagged=!root.get('StructTreeRoot').isNull()
  context.tagged=tagged
  const layered=!root.get('OCProperties').isNull()
  const canPlan=font&&!options.pack&&!options.rules&&!options.fonts
  report.engine='replay'
  if(options.pack)Object.assign(report,{pack:options.pack,crops:0,sources:[],placements:[],fallback:context.fallback})
  const buffer = new m.Buffer()
  const writer = new m.DocumentWriter(buffer, 'pdf', 'compress')
  const warnings = []
  m.setLog(message=>{if (warnings.length<10) warnings.push(message)})
  try {
    if(options.reflow){
      check(report.mode==='recompose'&&canPlan&&engine!=='replay'&&!tagged&&!layered,
        'Recompose paragraphs require a single static target and untagged local content')
      check(Array.isArray(options.reflow)&&options.reflow.length>0&&options.reflow.length<=64&&
        options.reflow.every(r=>Number.isInteger(r.page)&&r.page>=1&&r.page<=report.pages),'Invalid reflow selection')
      report.paragraphs=[]
    }
    let plans
    if(engine!=='replay'&&canPlan){
      try{
        plans=planObjects(doc,context,report,font,options.reflow,scan,options.onProgress)
      }catch(error){
        if(engine==='object'||layered||options.reflow)throw error
        report.fallbackReason=error.message
        report.changed=report.kept=report.protected=0
        report.missing=[]
        delete report.contextual
        context.mappings.get(font).clear()
        context.assigned.default=0
      }
    }
    if(plans){
      report.engine='object'
      applyObjects(doc,plans,font,context.mappings.get(font),unicodeMap,report,options.font[0]===79)
    }else{
      check(engine!=='object','Local rewrite requires a single static font')
      check(!layered,'Optional layers require local rewriting')
      if(tagged)report.tagWarning='Page replay cannot verify logical structure'
      for (let i=0; i<report.pages; i++) {
        const page = doc.loadPage(i)
        overlays.push([])
        context.page=i+1
        context.glyphIndex=-1
        rewrite(page,writer,font,report,context,overlays[i])
        options.onProgress?.({phase:'convert',page:i+1,total:report.pages})
        page.destroy()
      }
      writer.close()
      check(report.changed, 'No eligible text in this document')
      const revised = new m.PDFDocument(buffer), map = doc.newGraftMap()
      const cmaps=new Map()
      for(const [face,map] of context.mappings)if(map.size)cmaps.set(face.getName(),doc.addStream(unicodeMap(map),{}))
      for (let i=0; i<report.pages; i++) {
        const p = doc.loadPage(i), q = revised.loadPage(i)
        for (const key of ['Contents','Resources']) p.getObject().put(key, map.graftObject(q.getObject().get(key)))
        p.getObject().get('Resources','Font').forEach(f=>{
          const cmap=cmaps.get(f.get('BaseFont').asName())
          if(cmap)f.put('ToUnicode',cmap)
        })
        p.destroy()
        q.destroy()
      }
      map.destroy()
      revised.destroy()
      if (font && options.font[0] !== 0x4f && !context.hasCff) doc.subsetFonts()
    }
    report.typography={assigned:context.assigned,ruleMatches:Object.fromEntries(context.counts),verticalScale:Object.fromEntries(context.scales)}
    const saved = doc.saveToBuffer('garbage=1,compress')
    const pdf = saved.asUint8Array().slice()
    saved.destroy()
    const after = openPDF(pdf)
    const before = openPDF(bytes)
    check(after.countPages() === report.pages, 'Page count changed')
    for (let i=0; i<report.pages; i++) {
      const page = after.loadPage(i), source=before.loadPage(i)
      const left=scan(source), right=scan(page)
      if(source.getObject().getInheritable('Rotate').asNumber()||left.glyphs.some(g=>g.vertical||Math.abs(g.matrix[1])>.001)){
        report.readerReview??=[]
        report.readerReview.push(i+1)
      }
      const regions=report.paragraphs?.filter(p=>p.page===i+1)
      const value=regions?.length?confirmParagraphs(left,right,regions):left.value
      const offsets=compare({...left,value},right,report.mode)
      const a=graphics(source), b=graphics(page)
      const layerMatch=JSON.stringify(left.layers)===JSON.stringify(right.layers)
      check(layerMatch,'Changed optional layers')
      let differences=0
      for(let j=0;j<a.length;j++) if(a[j]!==b[j]) differences++
      check(!differences && a.length===b.length,'Non-text graphics changed on page '+(i+1))
      const risk=risks(right.glyphs,right.box)
      if(regions?.length)check(!risk.overflow&&risk.collisions<=risks(left.glyphs,left.box).collisions,'Paragraph introduced ink collisions')
      report.fidelity.push({page:i+1,...offsets,...risk,original:risks(left.glyphs,left.box),
        layerMatch,nonTextSamples:a.length,nonTextChanged:differences,images:right.images.length,tables:right.tables.length,
        formulas:right.formulas.length,links:right.links.length,annotations:right.annotations.length})
      source.destroy()
      page.destroy()
      options.onProgress?.({phase:'verify',page:i+1,total:report.pages})
    }
    before.destroy()
    report.review=!!report.readerReview||!!report.crops||!!report.tagWarning||!!report.contextual||report.missing.length>0||report.fidelity.some(p=>p.overflow||p.collisions)
    after.destroy()
    check(!warnings.length,'PDF renderer warning: '+warnings[0])
    return {pdf:report.crops?placeCrops(pdf,overlays,report):pdf,report}
  } finally {
    m.setLog(null)
    writer.destroy()
    buffer.destroy()
    doc.destroy()
    for(const face of context.faces.values())face.destroy()
  }
}

export function preview(bytes, index = 0, scale = 1.75) {
  const doc = openPDF(bytes)
  const page = doc.loadPage(index)
  const [, ,w,h] = boxOf(page)
  const ratio = Math.min(scale, 2400/Math.max(w,h))
  const image = page.toPixmap(m.Matrix.scale(ratio,ratio),m.ColorSpace.DeviceRGB,false,true)
  const png = image.asPNG().slice()
  image.destroy()
  page.destroy()
  doc.destroy()
  return png
}


