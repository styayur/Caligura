
self.onmessage = async ({data:{bytes,font,mode,index,existing}}) => {
  try {
    const {convert,preview,heatmap} = await import('./src/core.mjs')
    const {pdf,report} = existing || convert(bytes,{font,mode})
    const before = preview(bytes,index), after = preview(pdf,index)
    const diff=heatmap(bytes,pdf,index)
    postMessage({pdf,report,before,after,diff},[pdf.buffer,before.buffer,after.buffer,diff.buffer])
  } catch (error) { postMessage({error:error.message || '无法解析文档'}) }
}

