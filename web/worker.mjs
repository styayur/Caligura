
self.onmessage = async ({data:{bytes,font,mode,index,existing,chunk,style}}) => {
  try {
    const {convert,preview,heatmap,loadPack,preflight,inspect,templates} = await import('./src/core.mjs')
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
    const {pdf,report} = existing || convert(bytes,{font,mode,pack,...typography})
    if(coverage)report.coverage=coverage
    const before = preview(bytes,index), after = preview(pdf,index)
    const diff=heatmap(bytes,pdf,index)
    postMessage({pdf,report,before,after,diff},[pdf.buffer,before.buffer,after.buffer,diff.buffer])
  } catch (error) { postMessage({error:error.message || '无法解析文档'}) }
}

