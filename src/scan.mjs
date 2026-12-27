import m from 'mupdf'
import {repairPatch} from './repair.mjs'
import {openPDF,readFont,check,bounds} from './safety.mjs'
import {digest} from './bridge.mjs'

const formats={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',tif:'image/tiff',tiff:'image/tiff'}
const limit=16e6
const rgb=m.ColorSpace.DeviceRGB
function frame(page) {
  const [, ,w,h]=page.getBounds()
  check(w>0 && h>0 && w*h<=limit && Math.max(w,h)<=10000,'Oversize scan')
  const pix=page.toPixmap(m.Matrix.identity,rgb,false,false)
  return pix
}

export function scanDocument(input,type) {
  check(input instanceof Uint8Array && input.length<=bounds.bytes,'Scan size limit')
  if(type==='pdf'){
    const pdf=openPDF(input)
    for(let i=0;i<pdf.countPages();i++){
      const p=pdf.loadPage(i), t=p.toStructuredText('preserve-images')
      let images=0
      t.walk({onImageBlock(){images++}})
      check(images && !t.asText().trim() && !p.getObject().getInheritable('Rotate').asNumber() &&
        p.getTransform().every((v,j)=>Math.abs(v-[1,0,0,-1,0,p.getBounds()[3]][j])<0.001),'Expected an unrotated image PDF without text or crop offsets')
      t.destroy()
      p.destroy()
    }
    return pdf
  }
  check(Object.hasOwn(formats,type),'Unknown scan format')
  const pdf=new m.PDFDocument()
  const source=m.Document.openDocument(input,formats[type])
  check(source.countPages()>0 && source.countPages()<=100,'Image frame limit')
  let total=0
  for(let i=0;i<source.countPages();i++){
    const page=source.loadPage(i)
    const [, ,pw,ph]=page.getBounds()
    const raw=type==='png'||type==='jpeg'||type==='jpg'?new m.Image(input):null
    const w=raw?.getWidth()??Math.ceil(pw*1.5), h=raw?.getHeight()??Math.ceil(ph*1.5)
    check(w*h<=limit && w>0 && h>0 && (total+=w*h)<=32e6,'Image pixel limit')
    const pix=raw?null:page.toPixmap(m.Matrix.scale(w/pw,h/ph),rgb,false,false)
    const img=raw??new m.Image(pix)
    const obj=pdf.addImage(img)
    pdf.insertPage(-1,pdf.addPage([0,0,w,h],0,{XObject:{Scan:obj}},'q '+w+' 0 0 '+h+' 0 0 cm /Scan Do Q'))
    img.destroy()
    pix?.destroy()
    page.destroy()
  }
  source.destroy()
  return pdf
}

// Detect long rules and connected regions after masking OCR words. All regions are review hints.
export function regions(pix,words) {
  const w=pix.getWidth(),h=pix.getHeight(), data=pix.getPixels()
  const step=Math.max(6,Math.ceil(Math.max(w,h)/250)), cols=Math.ceil(w/step), rows=Math.ceil(h/step)
  const ink=new Uint16Array(rows*cols)
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
    const offset=3*(y*w+x)
    if(data[offset]+data[offset+1]+data[offset+2]<570)ink[Math.floor(y/step)*cols+Math.floor(x/step)]++
  }
  for(const {box:[x,y,b,d]} of words){
    for(let j=Math.max(0,Math.floor(y/step)-1);j<Math.min(rows,Math.ceil((y+d)/step)+1);j++)
      ink.fill(0,j*cols+Math.max(0,Math.floor(x/step)-1),j*cols+Math.min(cols,Math.ceil((x+b)/step)+1))
  }
  const found=[]
  for(let i=0;i<ink.length;i++){
    if(!ink[i])continue
    const todo=[i]
    let minX=cols,minY=rows,maxX=0,maxY=0,n=0
    while(todo.length){
      const id=todo.pop()
      if(!ink[id])continue
      n+=ink[id];ink[id]=0
      const x=id%cols,y=Math.floor(id/cols)
      minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)
      if(x)todo.push(id-1)
      if(x+1<cols)todo.push(id+1)
      if(y)todo.push(id-cols)
      if(y+1<rows)todo.push(id+cols)
    }
    const width=(maxX-minX+1)*step,height=(maxY-minY+1)*step
    if(width<step*3 || height<step*3)continue
    found.push({kind:n*4/(width*height)<0.32?'possible-table':'possible-illustration',box:[minX*step,minY*step,width,height]})
  }
  return found
}

export async function recognize(input,type,recognizer) {
  const doc=scanDocument(input,type)
  const result={schema:1,source:await digest(input),type,pages:[]}
  try {
    for(let i=0;i<doc.countPages();i++) {
      const page=doc.loadPage(i), pix=frame(page)
      const words=await recognizer(pix.asPNG().slice(),i)
      check(Array.isArray(words)&&words.length<=5000,'OCR word limit')
      for (const [order,w] of words.entries()) {
        check(typeof w.text==='string'&&w.text.length<=256&&Array.isArray(w.box)&&w.box.length===4&&
          w.box.every(Number.isFinite)&&w.box[0]>=0&&w.box[1]>=0&&w.box[2]>0&&w.box[3]>0&&
          w.box[0]+w.box[2]<=pix.getWidth()+1&&w.box[1]+w.box[3]<=pix.getHeight()+1&&
          (w.confidence==null||Number.isFinite(w.confidence)&&w.confidence>=0&&w.confidence<=1),'Invalid OCR result')
        w.suggestions=[]
        if(w.confidence==null||w.confidence<.9)w.suggestions.push('verify-reading')
        if(/[\uFFFD\p{Cf}]/u.test(w.text))w.suggestions.push('check-unicode')
        if(/[0O1Il]/.test(w.text)&&/\d/.test(w.text)&&/[a-z]/i.test(w.text))w.suggestions.push('check-digit-letter')
        w.order=order
        w.reviewed=false
        w.lowConfidence=w.confidence==null || w.confidence<0.9
      }
      result.pages.push({width:pix.getWidth(),height:pix.getHeight(),words,regions:regions(pix,words)})
      pix.destroy()
      page.destroy()
    }
    return result
  }finally{doc.destroy()}
}

function repair(pix,box){
  const [x,y,w,h]=box, pageWidth=pix.getWidth(), rgb=pix.getPixels()
  const samples=[]
  for(let col=x;col<x+w;col++)for(const row of [y-1,y+h])samples.push(3*(row*pageWidth+col))
  for(let row=y;row<y+h;row++)for(const col of [x-1,x+w])samples.push(3*(row*pageWidth+col))
  const color=[0,1,2].map(c=>{
    const values=samples.map(k=>rgb[k+c]).sort((a,b)=>a-b)
    check(values[Math.floor(values.length*.9)]-values[Math.floor(values.length*.1)]<45,'Complex background or cropped text. Adjust the box.')
    return (values[Math.floor(values.length/2)]/255).toFixed(5)
  })
  return color.join(' ')
}

export async function redraw(input,review,fontBytes) {
  check(review.schema===1 && review.source===await digest(input),'Review belongs to a different source')
  const doc=scanDocument(input,review.type), font=readFont(fontBytes), fontRef=doc.addFont(font)
  const searchable=review.render==='searchable'
  check(review.render==null||['searchable','redraw','texture'].includes(review.render),'Unknown scan rendering mode')
  const report={repairedInkPixels:0,searchableOnly:searchable,pages:doc.countPages(),words:0,changed:0,lowConfidence:0,mode:'reviewed-scan'}
  check(review.pages.length===report.pages,'Review page mismatch')
  const expected=[]
  for(let i=0;i<report.pages;i++){
    const p=doc.loadPage(i), pix=frame(p), part=review.pages[i]
    const W=pix.getWidth(),H=pix.getHeight(),height=p.getBounds()[3]
    check(W===part.width && H===part.height && part.words.length<=5000,'Review geometry mismatch')
    const overlays=[],text=[],boxes=[]
    const obj=p.getObject(), res=obj.getInheritable('Resources')
    if(review.render==='texture'&&!res.get('XObject').isDictionary())res.put('XObject',doc.newDictionary())
    let value=''
    for(const word of part.words){
      check(word.reviewed===true,'Review every recognition result before export')
      if(word.skip===true)continue
      const {box,text:label}=word
      check(typeof label==='string' && label.trim() && label.length<256 && !/[\x00-\x1f]/.test(label),'Invalid reviewed text')
      check(Array.isArray(box) && box.length===4 && box.every(Number.isInteger),'Expected an integer xywh box')
      const [x,y,w,h]=box
      check(x>0&&y>0&&w>0&&h>0&&x+w<W&&y+h<H && !boxes.some(([a,b,c,d])=>a<x+w && x<a+c && b<y+h && y<b+d),'Invalid or overlapping text regions')
      boxes.push(box)
      const codes=Array.from(label,c=>font.encodeCharacter(c.codePointAt(0)))
      check(codes.every(id=>id>0),'Missing target glyph. Choose another font or skip this region.')
      const advance=codes.reduce((n,id)=>n+font.advanceGlyph(id),0)
      check(advance>0,'Empty glyph sequence')
      const bottom=height-y-h
      if(review.render==='texture'){
        const name='CGPatch'+i+'_'+boxes.length
        check(res.get('XObject',name).isNull(),'Conflicting scan image resource')
        const {result,filled}=repairPatch(pix,box,repair(pix,box))
        const patch=new m.Image(result)
        res.get('XObject').put(name,doc.addImage(patch))
        patch.destroy()
        result.destroy()
        report.repairedInkPixels+=filled
        overlays.push('q '+[w,0,0,h,x,bottom].join(' ')+' cm /'+name+' Do Q')
      }else if(!searchable)overlays.push(repair(pix,box)+' rg '+[x,bottom,w,h].join(' ')+' re f')
      text.push('q '+x+' '+bottom+' '+w+' '+h+' re W n 0 g BT '+(searchable?'3 Tr ':'')+'/CaliguraOCR 1 Tf '+
        [(w/advance).toFixed(5),0,0,(h*0.87).toFixed(5),x,(bottom+h*.2).toFixed(5)].join(' ')+
        ' Tm <'+codes.map(id=>id.toString(16).padStart(4,'0')).join('')+'> Tj ET Q')
      value+=label
      report.words++
      report.changed+=codes.length
      if(word.confidence==null || word.confidence<.9) report.lowConfidence++
    }
    if(!res.get('Font').isDictionary())res.put('Font',doc.newDictionary())
    res.get('Font').put('CaliguraOCR',fontRef)
    const streams=new m.Buffer('q\n'), contents=obj.get('Contents')
    const append=v=>{
      check(v.isStream(),'Invalid scan stream')
      const stream=v.readStream()
      check(streams.length+stream.length<=bounds.bytes,'Expanded stream limit')
      streams.writeBuffer(stream)
      streams.write('\n')
      stream.destroy()
    }
    if(contents.isArray())contents.forEach(append)
    else append(contents)
    streams.write(['Q',...overlays,...text].join('\n'))
    obj.put('Contents',doc.addStream(streams,{}))
    streams.destroy()
    expected.push(value)
    pix.destroy();p.destroy()
  }
  check(report.words>0,'No confirmed words')
  if(fontBytes[0]!==79)doc.subsetFonts()
  const buf=doc.saveToBuffer('compress,garbage=1'),pdf=buf.asUint8Array().slice()
  buf.destroy();font.destroy();doc.destroy()
  const final=openPDF(pdf)
  const original=scanDocument(input,review.type)
  report.outsidePixels=0
  report.outsideChanged=0
  check(final.countPages()===report.pages,'Scan page count mismatch')
  for(let i=0;i<report.pages;i++){
    const page=final.loadPage(i), layer=page.toStructuredText('preserve-whitespace,preserve-images')
    let images=0
    layer.walk({onImageBlock(){images++}})
    check(images>0,'Original scan image missing')
    check(layer.asText().replace(/\s/g,'')===expected[i].replace(/\s/g,''),'Searchable layer differs from review')
    const before=original.loadPage(i), a=frame(before), b=frame(page)
    const W=a.getWidth(), H=a.getHeight()
    check(W===b.getWidth()&&H===b.getHeight(),'Image dimensions changed')
    const mask=new Uint8Array(W*H)
    for(const word of review.pages[i].words){
      if(word.skip||searchable)continue
      const [x,y,w,h]=word.box
      for(let row=y;row<y+h;row++)mask.fill(1,row*W+x,row*W+x+w)
    }
    const old=a.getPixels(), now=b.getPixels()
    for(let k=0;k<mask.length;k++){
      if(mask[k])continue
      report.outsidePixels++
      const j=k*3
      if(old[j]!==now[j]||old[j+1]!==now[j+1]||old[j+2]!==now[j+2])report.outsideChanged++
    }
    a.destroy();b.destroy();before.destroy()
    layer.destroy();page.destroy()
  }
  original.destroy();final.destroy()
  check(!report.outsideChanged,'Scan pixels changed outside approved boxes')
  return {pdf,report}
}
