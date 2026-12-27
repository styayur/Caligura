import m from 'mupdf'
import { Buffer } from 'node:buffer'
export function specimen(pages=1, rotate=0) {
  const pdf = new m.PDFDocument()
  const fonts = {S:pdf.addSimpleFont(new m.Font('Times-Roman')), B:pdf.addSimpleFont(new m.Font('Helvetica')),
    C:pdf.addCJKFont(new m.Font('zh-Hans'), 'zh-Hans',0,true)}
  const line = (font,size,x,y,value) => {
    const token = font === 'C' ? '<'+Buffer.from(value,'utf16le').swap16().toString('hex')+'>' : '('+value+')'
    return 'BT /'+font+' '+size+' Tf '+x+' '+y+' Td '+token+' Tj ET\n'
  }
  for(let p=0;p<pages;p++){
    const parts = [
      '0.19 0.34 0.27 rg',
      line('B',9,48,591,'FIELD NOTES     /     BOTANY'),line('B',9,399,591,'N. 0'+(p+1)),
      '48 575 384 0.7 re f',
      '0.11 0.16 0.13 rg', line('C',38,46,504,'竹林小记'),
      line('S',23,48,469,'The bamboo grove'),
      '0.24 0.36 0.26 rg',
      '310 407 m 327 444 355 505 394 558 c 360 502 342 451 315 407 c f',
      '0.34 0.48 0.36 rg',
      '350 485 m 314 496 297 514 280 561 c 321 525 333 515 350 485 c f',
      '365 511 m 350 534 352 543 347 563 c 368 545 364 529 365 511 c f',
      '341 462 m 358 489 390 496 435 508 c 410 481 396 478 341 462 c f',
      '335 455 m 357 461 390 451 403 416 c 381 440 360 442 335 455 c f',
      '0.11 0.16 0.13 rg',
      line('C',15,48,364,'雨后沿溪入山，竹叶上的水珠还没有落尽。'),
      line('C',15,48,335,'风从林间穿过，满地细碎的光影随之摇动。'),
      line('C',15,48,306,'停下脚步，才听见远处的水声。'),
      line('S',16,48,243,'After the rain, drops still cling to the bamboo leaves.'),
      line('S',16,48,219,'Light moves across the path with every passing breeze.'),
      line('S',16,48,195,'I stop to listen to the stream below.'),
      '0.19 0.34 0.27 rg','48 83 384 0.7 re f',
      line('B',9,48,58,'CALIGURA     /     SPECIMEN'),line('B',9,369,58,'LATE SPRING')
    ]
    pdf.insertPage(-1,pdf.addPage([0,0,480,640],rotate,{Font:fonts},parts.join('\n')))
  }
  const bytes = pdf.saveToBuffer('compress').asUint8Array().slice()
  pdf.destroy()
  return bytes
}

