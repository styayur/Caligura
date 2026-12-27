import m from 'mupdf'

export const bounds = { bytes: 48 * 1024 ** 2, pages: 500, glyphs: 300000, objects: 60000, pixels: 16e6 }
export function check(ok, reason) {
  if (!ok) throw new Error(reason)
}

export function openPDF(bytes) {
  check(bytes instanceof Uint8Array && bytes.length <= bounds.bytes, 'PDF size limit (48 MiB)')
  check(new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-', 'Expected a PDF')
  const doc = new m.PDFDocument(bytes)
  try{
    doc.disableJS()
    check(!doc.needsPassword() && !doc.getTrailer().get('Encrypt').isDictionary(), 'Encrypted PDF')
    check(!doc.wasRepaired(), 'Damaged PDF structure')
    check(doc.countObjects() <= bounds.objects, 'Too many PDF objects')
    check(doc.countPages() > 0 && doc.countPages() <= bounds.pages, 'Page limit (1–500)')
    const seen = new Set()
    let remaining = 800000
    function visit(value, depth) {
      check(--remaining > 0 && depth < 90, 'Excessive PDF complexity')
      if (value.isIndirect()) {
        const id = value.asIndirect()
        if (seen.has(id)) return
        seen.add(id)
        value = value.resolve()
      }
      if (value.isDictionary()) {
        const kind = value.get('Subtype').asName()
        if (kind === 'Image') {
          check(value.get('Width').asNumber() * value.get('Height').asNumber() <= bounds.pixels, 'Image pixel limit')
        }
        check(!['Redact','FileAttachment','RichMedia','3D','Movie','Sound','Screen'].includes(kind), 'Unsupported interactive annotation')
        check(value.get('FT').asName()!=='Sig'&&value.get('ByteRange').isNull()&&value.get('SigFlags').isNull(),'Signature requires original document')
        const action = value.get('S').asName()
        check(!['JavaScript','Launch','GoToR','GoToE','SubmitForm','ImportData','Rendition','Sound','Movie','RichMediaExecute'].includes(action), 'Unsafe action')
        if (action === 'URI') check(/^(https?:\/\/|mailto:)/i.test(value.get('URI').asString()), 'Unsupported link scheme')
        check(!['EmbeddedFile','Sig','Filespec'].includes(value.get('Type').asName()), 'Attachment or signed PDF')
      } else if (!value.isArray()) return
      value.forEach((v,k) => {
        check(!['JS','JavaScript','AA','OpenAction','XFA','AcroForm','EmbeddedFiles','EF','RichMediaContent'].includes(k), 'Active content or interactive form')
        visit(v, depth + 1)
      })
    }
    visit(doc.getTrailer(), 0)
    return doc
  }catch(error){doc.destroy();throw error}
}

export function readFont(bytes,name='Caligura') {
  check(bytes instanceof Uint8Array && bytes.length >= 64 && bytes.length <= 24 * 1024 ** 2, 'Expected a TTF/OTF up to 24 MiB')
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  check([0x10000, 0x4f54544f].includes(data.getUint32(0)), 'Expected a static TTF/OTF')
  const count = data.getUint16(4)
  let rights
  for (let i=0; i<count; i++) {
    const pos = 12+i*16, offset = data.getUint32(pos+8), size = data.getUint32(pos+12)
    check(offset+size <= bytes.length, 'Truncated font table')
    const tag = data.getUint32(pos)
    if (tag === 0x4f532f32 && size >= 10) rights = data.getUint16(offset+8)
    check(tag !== 0x66766172, 'Variable fonts require a static instance')
  }
  check(rights === 0 || rights === 8, 'Embedding or subsetting rights insufficient or unknown')
  return new m.Font(name, bytes)
}
