
self.onmessage = async ({data:{bytes,font,mode,index,existing,chunk,style,reflow}}) => {
  try {
    const {convert,preview,heatmap,loadPack,preflight,inspect,scenePage,templates} = await import('./src/core.mjs')
    const typography={optical:style==='serif'}
    if(!existing && Object.hasOwn(templates,style)){
      const load=async name=>new Uint8Array(await (await fetch('./assets/'+name)).arrayBuffer())
      typography.fonts={serif:await load('SourceSerif4-Regular.otf')}
      if(style==='mixed'){
        typography.fonts.japanese=await load('KleeOne-Regular.ttf')
        typography.fonts.korean=await load('NanumPenScript-Regular.ttf')
      }
      typography.rules=templates[style]
      typography.optical=true
    }
    const pack=chunk&&!existing?await loadPack(JSON.parse(chunk),{confirmed:true}):null
    const coverage=pack?preflight(inspect(bytes),pack):null
    const {pdf,report} = existing || convert(bytes,{font,mode,pack,...typography,reflow,
      onProgress:progress=>{if(progress.total>1)postMessage({progress})}})
    if(coverage)report.coverage=coverage
    const before = preview(bytes,index), after = preview(pdf,index)
    const diff=heatmap(bytes,pdf,index)
    const {lines,box,tables,formulas,readingOrder,orderEvidence,paragraphs}=scenePage(bytes,index)
    const structure={box,tables:tables.length,formulas:formulas.length,orderEvidence,
      lines:readingOrder.map(n=>({order:n,box:lines[n].box,role:lines[n].role})),
      paragraphs:paragraphs.filter(p=>p.lines.length>1&&p.lines.length<=24&&p.lines.every(n=>!lines[n].role))
        .map(p=>({...p,page:index+1,label:lines[p.lines[0]].chars.slice(0,12).map(c=>c.value).join('')}))}
    postMessage({pdf,report,before,after,diff,structure},[pdf.buffer,before.buffer,after.buffer,diff.buffer])
  } catch (error) { postMessage({error:error.message || '无法解析文档'}) }
}

