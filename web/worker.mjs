
self.onmessage = async ({data:{bytes,font,mode,index,existing,chunk}}) => {
  try {
    const {convert,preview,heatmap,loadPack,preflight,inspect} = await import('./src/core.mjs')
    const pack=chunk&&!existing?await loadPack(JSON.parse(chunk),{confirmed:true}):null
    const coverage=pack?preflight(inspect(bytes),pack):null
    const {pdf,report} = existing || convert(bytes,{font,mode,pack})
    if(coverage)report.coverage=coverage
    const before = preview(bytes,index), after = preview(pdf,index)
    const diff=heatmap(bytes,pdf,index)
    postMessage({pdf,report,before,after,diff},[pdf.buffer,before.buffer,after.buffer,diff.buffer])
  } catch (error) { postMessage({error:error.message || '无法解析文档'}) }
}

