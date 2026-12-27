import m from 'mupdf'
import {check,openPDF} from './safety.mjs'

// Only reviewed crops become page images. Text remains in the original order at zero opacity.
export function placeCrops(bytes,pages,report) {
  const doc=openPDF(bytes)
  const resources=new Map()
  try {
    for(const [index,crops] of pages.entries()) {
      if(!crops.length)continue
      const page=doc.loadPage(index)
      const p=page.getObject(), res=p.get('Resources')
      if(!res.get('XObject').isDictionary())res.put('XObject',doc.newDictionary())
      const commands=[]
      for(const {entry,matrix} of crops){
        const key=entry.record.assetSha256
        if(!resources.has(key)){
          const image=new m.Image(entry.bytes)
          resources.set(key,doc.addImage(image))
          image.destroy()
        }
        const name='CG'+key
        res.get('XObject').put(name,resources.get(key))
        check(matrix.every(Number.isFinite),'Invalid crop transform')
        commands.push('q '+matrix.map(n=>n.toFixed(6)).join(' ')+' cm /'+name+' Do Q')
      }
      const contents=p.get('Contents')
      const streams=doc.newArray()
      if(contents.isArray())contents.forEach(v=>streams.push(v))
      else streams.push(contents)
      streams.push(doc.addStream(commands.join('\n'),{}))
      p.put('Contents',streams)
      page.destroy()
    }
    const old=doc.getMetaData('info:Subject')??''
    doc.setMetaData('info:Subject',old+'\nCaligura glyph credits '+JSON.stringify(report.sources))
    const buf=doc.saveToBuffer('garbage=1,compress')
    const result=buf.asUint8Array().slice()
    buf.destroy()
    const checked=openPDF(result), baseline=openPDF(bytes)
    check(checked.countPages()===report.pages,'Crop output page count changed')
    for(let i=0;i<pages.length;i++){
      if(!pages[i].length)continue
      const page=checked.loadPage(i)
      const original=baseline.loadPage(i)
      check(original.toStructuredText('preserve-whitespace').asText()===page.toStructuredText('preserve-whitespace').asText(),'Text changed after crop placement')
      original.destroy()
      let images=0
      const text=page.toStructuredText('preserve-images')
      text.walk({onImageBlock(){images++}})
      check(images===report.fidelity[i].images+pages[i].length,'Crop outside page or image count changed')
      text.destroy()
      page.destroy()
    }
    checked.destroy()
    baseline.destroy()
    return result
  }finally{doc.destroy()}
}
