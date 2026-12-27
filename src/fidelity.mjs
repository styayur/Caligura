import m from 'mupdf'

// Some substitute CJK fonts report the entire font bbox for each character.
// Measure individual glyph ink on a temporary mask. Never use this as PDF content.
export function ink(cache,face,gid,code,matrix) {
  const key=face.pointer+':'+gid
  if (!cache.has(key)){
    const pix=new m.Pixmap(m.ColorSpace.DeviceGray,[0,0,128,128],false)
    pix.clear(255)
    const device=new m.DrawDevice(m.Matrix.identity,pix), text=new m.Text()
    text.showGlyph(face,[48,0,0,-48,32,80],gid,code)
    device.fillText(text,m.Matrix.identity,m.ColorSpace.DeviceGray,[0],1)
    device.close()
    const pixels=pix.getPixels()
    let x0=128,x1=-1,y0=128,y1=-1
    for(let i=0;i<pixels.length;i++) {
      if(pixels[i]>=224) continue
      const x=i%128,y=i>>7
      x0=Math.min(x0,x); x1=Math.max(x1,x)
      y0=Math.min(y0,y); y1=Math.max(y1,y)
    }
    text.destroy()
    device.destroy()
    pix.destroy()
    if(x0===0 || x1===127 || y0===0 || y1===127)throw Error('Glyph exceeds ink measurement window')
    cache.set(key,x1<0?[0,0,0,0]:[(x0-32)/48,(79-y1)/48,(x1-31)/48,(80-y0)/48])
  }
  return m.Rect.transform(cache.get(key),matrix)
}

export function structure(page, lines, images) {
  const cache=new Map()
  const links = page.getLinks().map(link=>({box:link.getBounds(),uri:link.getURI()}))
  const annotations = page.getAnnotations().map(note=>({type:note.getType(),box:note.getBounds(),text:note.getContents()}))
  const formulas=[], paragraphs=[], tables=[]
  const fonts=[]
  const resources=page.getObject().getInheritable('Resources')
  if(resources.isDictionary())resources.get('Font').forEach((value,key)=>{
    const base=value.get('DescendantFonts',0)
    const desc=(base.isDictionary()?base:value).get('FontDescriptor')
    fonts.push({resource:key,object:value.isIndirect()?value.asIndirect():null,
      baseFont:value.get('BaseFont').asName(),subtype:value.get('Subtype').asName(),
      embedded:desc.isDictionary()&&['FontFile','FontFile2','FontFile3'].some(k=>desc.get(k).isStream()),
      toUnicode:value.get('ToUnicode').isStream()})
  })
  const paintedImages=[],vectors=[], glyphs=[],layers=[],paint=[],stack=[]
  const record=(type,index)=>{
    if(paint.length>300000)throw Error('Scene complexity limit')
    paint.push({type,index,layer:stack.at(-1)??null})
  }
  const device=new m.Device({
    beginLayer(name){stack.push(layers.push({name,parent:stack.at(-1)??null})-1)},
    endLayer(){stack.pop()},
    fillImage(image,ctm){record('image',paintedImages.push(m.Rect.transform([0,0,1,1],ctm))-1)},
    fillPath(path,evenOdd,ctm) { record('vector',vectors.push(path.getBounds(null,ctm))-1) },
    strokePath(path,stroke,ctm) { record('vector',vectors.push(path.getBounds(stroke,ctm))-1) },
    fillText(text,ctm) {
      text.walk({showGlyph(face,trm,gid,code,vertical){
        if(glyphs.length>=300000) throw Error('Glyph budget exceeded')
        const matrix=m.Matrix.concat(trm,ctm)
        const box=ink(cache,face,gid,code,matrix)
        record('glyph',glyphs.length)
        glyphs.push({matrix,box,gid,code,font:face.getName(),vertical})
      }})
    }
  })
  try {page.runPageContents(device,m.Matrix.identity);device.close()} finally {device.destroy()}
  for(const [order,line] of lines.entries()) {
    const value=line.chars.map(c=>c.value).join('')
    line.order=order
    line.baseline=line.chars[0]?.origin
    if(/[=∫∑√±≤≥≈×÷∂∞∇]|\p{Sm}/u.test(value)||line.chars.some(c=>/math|symbol|cmmi|cmsy/i.test(c.font))){
      line.kind='formula'
      formulas.push(order)
    }else if(line.chars.some(c=>/courier|mono|consolas/i.test(c.font)))line.kind='code'
    const prev=paragraphs.at(-1), size=line.chars[0]?.size||0
    if(prev && !line.kind && !prev.kind && Math.abs(line.box[0]-prev.box[0])<size &&
        line.box[1]>=prev.box[3]-size*0.5 && line.box[1]<prev.box[3]+size){
      prev.lines.push(order);prev.box[2]=Math.max(prev.box[2],line.box[2]);prev.box[3]=line.box[3]
    }else paragraphs.push({lines:[order],box:[...line.box],kind:line.kind})
  }
  // Candidates only. Cells in a ruled region still carry their original line IDs.
  for (const box of vectors.slice(0,1500)) {
    if(box[2]-box[0]<30 || box[3]-box[1]<20) continue
    const cells=lines.filter(l=>l.box[0]>=box[0]&&l.box[1]>=box[1]&&l.box[2]<=box[2]&&l.box[3]<=box[3])
    if(cells.length>=4 && new Set(cells.map(l=>Math.round(l.box[0]))).size>=2 &&
       !tables.some(t=>t.box.every((v,i)=>v===box[i])))tables.push({box,lines:cells.map(c=>c.order)})
  }
  return {links,annotations,formulas,paragraphs,tables,vectors,glyphs,layers,paint,paintedImages,fonts}
}

export function risks(glyphs,box) {
  const ink=glyphs.filter(g=>g.code!==32 && g.box[0]<g.box[2] && g.box[1]<g.box[3])
  let collisions=0,overflow=0
  const byX=ink.sort((a,b)=>a.box[0]-b.box[0])
  let comparisons=0
  for(const [i,{box:a}] of byX.entries()) {
    if(a[0]<box[0]||a[1]<box[1]||a[2]>box[2]||a[3]>box[3]) overflow++
    for(let j=i+1;j<byX.length && byX[j].box[0]<a[2];j++) {
      if(++comparisons>2e6)throw Error('Collision check complexity limit')
      const b=byX[j].box, x=Math.min(a[2],b[2])-b[0], y=Math.min(a[3],b[3])-Math.max(a[1],b[1])
      const smaller=Math.min((a[2]-a[0])*(a[3]-a[1]),(b[2]-b[0])*(b[3]-b[1]))
      if (y>0 && x*y>smaller*0.2)collisions++
    }
  }
  return {overflow,collisions}
}
