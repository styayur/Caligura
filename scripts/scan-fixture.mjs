import m from 'mupdf'
export function scanFixture(type='png') {
  const d=new m.PDFDocument()
  const font=d.addSimpleFont(new m.Font('Helvetica'))
  const text='BT /F 36 Tf 55 95 Td (Spring rain) Tj ET '
  const figure='0.2 0.4 0.2 rg 420 50 100 110 re f '
  const table='0 g 265 35 115 130 re 265 100 m 380 100 l 320 35 m 320 165 l S'
  d.insertPage(-1,d.addPage([0,0,640,200],0,{Font:{F:font}},text+figure+table))
  const p=d.loadPage(0).toPixmap(m.Matrix.identity,m.ColorSpace.DeviceRGB,false)
  if(type==='png')return p.asPNG().slice()
  if(type==='jpeg')return p.asJPEG(95).slice()
  if(type==='pdf'){
    const doc=new m.PDFDocument()
    doc.insertPage(-1,doc.addPage([0,0,640,200],0,{XObject:{I:doc.addImage(new m.Image(p))}},'q 640 0 0 200 0 0 cm /I Do Q'))
    return doc.saveToBuffer('compress').asUint8Array().slice()
  }
  // Baseline, uncompressed, grayscale, single-strip TIFF.
  const tags=[[256,4,640],[257,4,200],[258,3,8],[259,3,1],[262,3,1],[273,4,134],[277,3,1],[278,4,200],[279,4,128000],[284,3,1]]
  const bytes=new Uint8Array(134+128000)
  const view=new DataView(bytes.buffer)
  bytes.set([73,73,42,0,8,0,0,0,10,0])
  tags.forEach(([key,type,value],i)=>{
    const start=10+12*i
    view.setUint16(start,key,true)
    view.setUint16(start+2,type,true)
    view.setUint32(start+4,1,true)
    view.setUint32(start+8,value,true)
  })
  const pixels=p.getPixels()
  for(let i=0;i<128000;i++)bytes[134+i]=pixels[3*i]
  return bytes
}
export const words=()=>[{text:'Spring',box:[50,70,112,48],confidence:null},{text:'rain',box:[165,70,70,48],confidence:0.65}]
