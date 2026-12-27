import m from 'mupdf'
import {Buffer} from 'node:buffer'
export function asian(vertical=false){
  const d=new m.PDFDocument()
  const rows=[['zh-Hans','春雨、山水。'],['ja','はるの雨。'],['ko','봄비와 하늘']]
  const font={}, ops=[]
  for(const [i,[lang,text]] of rows.entries()){
    font['F'+i]=d.addCJKFont(new m.Font(lang),lang,vertical?1:0,true)
    const pos=vertical?[360-i*105,420]:[36,360-i*92]
    ops.push('BT /F'+i+' 28 Tf '+pos.join(' ')+' Td <'+Buffer.from(text,'utf16le').swap16().toString('hex')+'> Tj ET')
  }
  d.insertPage(-1,d.addPage([0,0,480,480],0,{Font:font},ops.join('\n')))
  return d.saveToBuffer('compress').asUint8Array().slice()
}
