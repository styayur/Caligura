const el = id => document.getElementById(id)
let packFile
el('face').add(new Option('导入字形集…','load-pack'))
el('face').add(new Option('中日韩 · 混排','mixed'),2)
el('face').add(new Option('标题与正文','headings'),3)
el('pack').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file || file.size>32*1024**2)return message('字形集上限 32 MiB')
  if(!confirm('请先查阅字形集的来源、识读与许可。已确认有权使用、改编和再分发，并会保留署名与相同方式共享要求？'))return run()
  packFile=file
  el('face').querySelector('[value=pack]')?.remove()
  el('face').add(new Option(file.name,'pack',true,true),1)
  run()
}
let files = [], custom, active, timer, result, index=0, zoom=100, generation=0
const panes = [...document.querySelectorAll('article div')]
const defaultFont = fetch('assets/MaShanZheng-Regular.ttf').then(response => response.arrayBuffer())
const message = text => el('status').textContent = text
const url = (bytes,type) => URL.createObjectURL(new Blob([bytes],{type}))

function setZoom(value) {
  zoom=Math.min(350,Math.max(50,value))
  el('zoom').textContent=zoom+'%'
  for(const img of [document.querySelector('figure'),el('after')])img.style.width=zoom+'%'
}
for(const [i,pane] of panes.entries()) pane.onscroll=()=>{
  const other=panes[1-i]
  other.scrollTop=pane.scrollTop
  other.scrollLeft=pane.scrollLeft
}
function cancel() {
  generation++
  el('stop').hidden=true
  el('region').hidden=true
  el('structure').setAttribute('aria-pressed','false')
  el('boxes').replaceChildren()
  active?.terminate()
  clearTimeout(timer)
  for(const img of document.images) {
    URL.revokeObjectURL(img.src)
    img.hidden=true
  }
  for(const id of ['save','details','prev','next','diff','json','structure']) el(id).disabled=true
  el('diff').setAttribute('aria-pressed','false')
  el('label').textContent='转换后'
  el('report').textContent=''
  el('pages').textContent='–'
}
async function run(page=0,existing=null,reflow) {
  cancel()
  result=null
  const token=generation, file=files[el('queue').selectedIndex]
  el('stop').hidden=false
  message('正在本机处理…')
  try {
    if (!file || file.size>48*1024**2) throw Error('文件大小上限 48 MiB')
    const bytes=new Uint8Array(await file.arrayBuffer())
    const font=new Uint8Array(el('face').value==='custom'?await custom.arrayBuffer():el('face').value==='serif'?await (await fetch('assets/SourceSerif4-Regular.otf')).arrayBuffer():await defaultFont).slice()
    const chunk=el('face').value==='pack'?await packFile.text():null
    if(token!==generation) return
    const worker=active=new Worker('./worker.mjs',{type:'module'})
    timer=setTimeout(()=>{cancel();message('任务已超时')},90000)
    worker.onerror=()=>{cancel();message('无法启动转换，请检查本地资源')}
    worker.onmessage=({data})=>{
      if(token!==generation) return
      if(data.progress){
        const {page,total,phase}=data.progress
        message((phase==='verify'?'正在回读':'正在转换')+' · '+page+' / '+total)
        return
      }
      el('stop').hidden=true
      worker.terminate()
      clearTimeout(timer)
      if(data.error) return message('未导出 · '+data.error)
      const {pdf,report,before,after}=data
      result={pdf,report,after,diff:data.diff,structure:data.structure}
      el('structure').disabled=false
      index=page
      for(const [id,png] of Object.entries({before,after})) {
        el(id).src=url(png,'image/png')
        el(id).hidden=false
      }
      el('pages').textContent=(index+1)+' / '+report.pages
      el('prev').disabled=!index
      el('next').disabled=index+1>=report.pages
      el('save').disabled=el('details').disabled=el('diff').disabled=el('json').disabled=false
      el('report').textContent=JSON.stringify(report,null,2)
      const flags=report.fidelity.reduce((n,p)=>n+p.overflow+p.collisions,0)
      const caution=report.tagWarning?' · 逻辑标签未验证':report.contextual?' · 复杂字簇保留原形':report.crops?' · 请核对字源与识读':report.readerReview?' · 请核对旋转或竖排阅读顺序':''
      message((report.paragraphs?'局部重排 · ':'')+'转换 '+report.changed+' · 保留 '+report.kept+' · 缺字 '+report.missing.length+
        (flags?' · 请复核 '+flags+' 处重叠或越界':'')+caution)
    }
    const style=el('face').value
    worker.postMessage({bytes,font,mode:el('mode').value,index:page,existing,chunk,style,reflow},[bytes.buffer,font.buffer])
  } catch(error){if(token===generation){el('stop').hidden=true;message(error.message)}}
}
function load(list) {
  if(!list.length) return
  if(list.length>1000)return message('一次最多选择 1000 个文件')
  files=[...list]
  el('queue').replaceChildren(...files.map((file,i)=>new Option(file.name,i)))
  run()
}
el('save').onclick=()=>{
  if(!result)return
  const link=document.createElement('a')
  link.href=url(result.pdf,'application/pdf')
  link.download=files[el('queue').selectedIndex].name.replace(/\.pdf$/i,'')+'.caligura.pdf'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
el('info').onclick=el('details').onclick=()=>el('panel').showModal()
el('json').onclick=()=>{
  if(!result)return
  const link=document.createElement('a')
  link.href=url(JSON.stringify(result.report,null,2),'application/json')
  link.download='caligura-report.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
el('offline').onclick=async()=>{
  el('offline').disabled=true
  const status=el('offlineStatus')
  status.textContent='正在缓存应用、字体和示例，不包含个人文档…'
  try{
    const registration=await navigator.serviceWorker.register('./sw.js',{scope:'./'})
    await registration.update()
    await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(reject,60000))])
    status.textContent='离线资源已就绪。'
  }catch{
    status.textContent='离线准备失败，请检查网络、浏览器权限与可用空间。'
    el('offline').disabled=false
  }
}
el('file').onchange=e=>{load(e.target.files);e.target.value=''}
el('open').onclick=()=>el('file').click()
el('custom').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  if(file.size>24*1024**2)return message('字体大小上限 24 MiB')
  custom=file
  el('face').querySelector('[value=custom]')?.remove()
  el('face').add(new Option(file.name,'custom',true,true),1)
  run()
}
el('face').onchange=e=>{
  if(e.target.value==='load-pack'){
    e.target.value='ma'
    cancel()
    message('请选择 Calligra v1 或自定义字形集')
    el('pack').click()
    return
  }
  if(e.target.value==='import'){
    e.target.value=custom?'custom':'ma'
    cancel()
    el('custom').click()
    message('请选择字体文件')
  }else run()
}
el('custom').oncancel=()=>run()
el('pack').oncancel=()=>run()
el('queue').onchange=el('mode').onchange=()=>run()
el('prev').onclick=()=>run(index-1,{pdf:result.pdf,report:result.report})
el('next').onclick=()=>run(index+1,{pdf:result.pdf,report:result.report})
el('diff').onclick=()=>{
  const show=el('diff').getAttribute('aria-pressed')!=='true'
  el('diff').setAttribute('aria-pressed',String(show))
  el('label').textContent=show?'差异热力图':'转换后'
  URL.revokeObjectURL(el('after').src)
  el('after').src=url(show?result.diff:result.after,'image/png')
}
el('more').onclick=()=>setZoom(zoom+25)
el('less').onclick=()=>setZoom(zoom-25)
el('zoom').onclick=()=>setZoom(100)
window.ondragover=e=>{e.preventDefault();document.body.classList.add('drag')}
window.ondragleave=()=>document.body.classList.remove('drag')
window.ondrop=e=>{e.preventDefault();document.body.classList.remove('drag');load(e.dataTransfer.files)}
try {
  const response=await fetch('example.pdf')
  if(!files.length)load([new File([await response.blob()],'示例 · 竹林小记.pdf')])
} catch {message('示例不可用，请导入文档')}


el('stop').onclick=()=>{
  cancel()
  result=null
  message('已取消。切换文档或模式可重新开始。')
}
function drawRegions(){
  const {lines,box,paragraphs}=result.structure
  const selected=paragraphs[el('paragraph').selectedIndex]?.lines??[]
  const svg=el('boxes')
  svg.setAttribute('viewBox',box.join(' '))
  svg.replaceChildren()
  for(const [rank,line] of lines.slice(0,600).entries()){
    const [x,y,r,b]=line.box
    const rect=document.createElementNS(svg.namespaceURI,'rect')
    for(const [key,value] of Object.entries({x,y,width:r-x,height:b-y}))rect.setAttribute(key,value)
    rect.setAttribute('class',selected.includes(line.order)?'selected':line.role?'protected':'body')
    const label=document.createElementNS(svg.namespaceURI,'text')
    label.setAttribute('x',Math.max(0,x-14))
    label.setAttribute('y',y+8)
    label.textContent=rank+1
    svg.append(rect,label)
  }
}
el('structure').onclick=()=>{
  const open=el('region').hidden
  el('structure').setAttribute('aria-pressed',String(open))
  el('region').hidden=!open
  if(!open)return el('boxes').replaceChildren()
  const {lines,tables,formulas,orderEvidence,paragraphs}=result.structure
  el('summary').textContent=lines.length+' 行 · 表格 '+tables+' · 公式 '+formulas+' · '+
    (orderEvidence==='unknown'?'源顺序':'推断顺序')+(lines.length>600?'（前 600 行）':'')
  const allowed=['ma','custom'].includes(el('face').value)&&paragraphs.length>0
  el('paragraph').hidden=el('compose').hidden=!allowed
  el('reset').hidden=!result.report.paragraphs
  el('paragraph').replaceChildren(...paragraphs.map((p,i)=>new Option(p.label+'…',i)))
  drawRegions()
}
el('paragraph').onchange=drawRegions
el('compose').onclick=()=>{
  const {page,lines,box}=result.structure.paragraphs[el('paragraph').selectedIndex]
  el('mode').value='recompose'
  run(index,null,[{page,lines,box}])
}
el('reset').onclick=()=>run(index)
