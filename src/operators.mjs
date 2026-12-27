import {check} from './safety.mjs'

// Offsets are bytes. Literal strings, hex strings, escaped names and comments
// are opaque to the operator scanner. Reject inline image data and unknown syntax.
const space=c=>c===0||c===9||c===10||c===12||c===13||c===32
const delimiter=c=>space(c)||[40,41,60,62,91,93,123,125,47,37].includes(c)
const ascii=(bytes,a,b)=>new TextDecoder('ascii').decode(bytes.subarray(a,b))
function *tokens(bytes){
  let i=0,n=0
  while(i<bytes.length){
    check(++n<=500000,'Operator budget')
    const start=i,c=bytes[i++]
    if(space(c)){while(space(bytes[i]))i++;continue}
    if(c===37){while(i<bytes.length&&bytes[i]!==10&&bytes[i]!==13)i++;continue}
    if(c===40){
      let depth=1,size=0
      while(i<bytes.length&&depth){
        const k=bytes[i++]
        if(k===92){
          const escaped=bytes[i++]
          if(escaped===13||escaped===10){
            if(escaped===13&&bytes[i]===10)i++
            continue
          }
          if(escaped>=48&&escaped<=55)for(let j=0;j<2&&bytes[i]>=48&&bytes[i]<=55;j++)i++
        }else if(k===40)depth++
        else if(k===41)depth--
        else if(k===13&&bytes[i]===10)i++
        if(depth)size++
      }
      check(!depth&&i<=bytes.length,'Unclosed PDF string')
      yield {start,end:i,size}
    }else if(c===60&&bytes[i]!==60){
      let digits=0
      while(i<bytes.length&&bytes[i]!==62){
        const k=bytes[i++]
        if(space(k))continue
        check(k>=48&&k<=57||k>=65&&k<=70||k>=97&&k<=102,'Invalid PDF hex string')
        digits++
      }
      check(bytes[i++]===62,'Unclosed PDF hex string')
      yield {start,end:i,size:Math.ceil(digits/2)}
    }else{
      if((c===60||c===62)&&bytes[i]===c)i++
      else if(!delimiter(c)||c===47)while(i<bytes.length&&!delimiter(bytes[i]))i++
      check(i-start<=256,'Oversized operand')
      yield {start,end:i,word:ascii(bytes,start,i)}
    }
  }
}

const numeric=w=>/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(w)
export function textObjects(bytes,resources){
  const objects=[]
  let bt,dict=0
  for(const t of tokens(bytes)){
    const w=t.word
    if(w==='<<'){dict++;continue}
    if(w==='>>'){check(--dict>=0,'Unbalanced dictionary');continue}
    if(dict){check(!bt,'Inline dictionary in text');continue}
    check(!['BI','ID','EI','Tz','Tc','Tw','Tr','Ts',"'",'"','gs'].includes(w),'Stateful operator '+w)
    if(w==='BT'){
      check(!bt,'Nested text object')
      bt={args:[],start:t.start,count:0}
      continue
    }
    if(!bt){
      check(!['ET','Tj','TJ','Tf'].includes(w),'Unexpected text operator')
      continue
    }
    const a=bt.args
    if(t.size!=null||numeric(w)||w.startsWith('/')||w==='['||w===']'){
      a.push(t)
      continue
    }
    if(w==='Tf'){
      check(!bt.font&&a.length===2&&/^\/[\w.-]+$/.test(a[0].word)&&numeric(a[1].word)&&+a[1].word>0,'Expected explicit font')
      bt.font=a[0].word
      bt.size=a[1].word
      const f=resources.get('Font',bt.font.slice(1))
      const kind=f.get('Subtype').asName(),enc=f.get('Encoding').asName()
      if(['TrueType','Type1'].includes(kind))bt.stride=1
      else if(kind==='Type0'&&['Identity-H','UniGB-UTF16-H','UniGB-UCS2-H','UniJIS-UTF16-H','UniKS-UTF16-H'].includes(enc))bt.stride=2
      else throw Error('Variable-width or unsupported source encoding')
    }else if(w==='Tm'||w==='Td'){
      check(!bt.show&&a.length===(w==='Tm'?6:2)&&a.every(k=>numeric(k.word)),'Complex text matrix')
    }else if(w==='Tj'||w==='TJ'){
      check(!bt.show&&bt.font&&(w==='Tj'?a.length===1&&a[0].size!=null:
        a[0]?.word==='['&&a.at(-1)?.word===']'&&a.slice(1,-1).every(k=>k.size!=null||numeric(k.word))),'Complex text show')
      for(const item of a)if(item.size){
        check(item.size%bt.stride===0,'Unaligned character code')
        bt.count+=item.size/bt.stride
      }
      bt.show=[a[0].start,t.end]
    }else if(w==='ET'){
      check(!a.length&&bt.show&&bt.count,'Incomplete text object')
      objects.push(bt)
      bt=null
      continue
    }else throw Error('Unsupported text operator '+w)
    a.length=0
  }
  check(!bt&&!dict,'Unclosed content')
  return objects
}
