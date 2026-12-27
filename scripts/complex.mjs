import m from 'mupdf'
export function paper(rotate=0) {
  const d=new m.PDFDocument()
  const f=d.addSimpleFont(new m.Font('Times-Roman'))
  const body=['0.1 0.2 0.1 rg']
  const line=(x,y,v,size=12)=>body.push('BT /F '+size+' Tf '+x+' '+y+' Td ('+v+') Tj ET')
  line(45,760,'Natural history / Spring',9)
  line(45,700,'Field observations',24)
  for (const x of [45,320]) {
    line(x,650,x===45?'First column':'Second column',16)
    line(x,624,'Water follows the contour lines.')
    line(x,606,'The observation lasts one day.')
  }
  line(45,540,'E = mc2')
  body.push('0 0 0 RG 45 380 390 100 re S 45 430 m 435 430 l 235 380 m 235 480 l S')
  for(const [x,y,v] of [[58,450,'Area'],[255,450,'Count'],[58,400,'South'],[255,400,'26']])line(x,y,v)
  line(45,180,'1. Measured before the summer rain.',9)
  line(270,40,'Page 1',9)
  body.push('BT /F 12 Tf 0 1 -1 0 540 400 Tm (Rotated text) Tj ET')
  const pix=new m.Pixmap(m.ColorSpace.DeviceRGB,[0,0,30,30],false)
  pix.clear(120)
  const image=d.addImage(new m.Image(pix))
  body.push('q 60 0 0 60 63 270 cm /I Do Q')
  d.insertPage(-1,d.addPage([0,0,600,800],rotate,{Font:{F:f},XObject:{I:image}},body.join('\n')))
  const p=d.loadPage(0)
  p.createLink([40,70,245,110],'https://example.org/')
  const note=p.createAnnotation('Text')
  note.setContents('Margin note')
  note.setRect([470,200,490,220])
  note.update()
  return d.saveToBuffer('compress').asUint8Array().slice()
}
