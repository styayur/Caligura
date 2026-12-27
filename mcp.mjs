#!/usr/bin/env node
import {realpathSync,statSync} from 'node:fs'
import {discover,inWorkspace,readInput,run,publish,version} from './sdk.mjs'

const root=realpathSync(process.argv[2]??'.')
if(!process.argv[2] || !statSync(root).isDirectory())throw Error('Pass a dedicated document directory')
const name={type:'string',pattern:'^[^/\\\\]+\\.[Pp][Dd][Ff]$'}
const schema=(properties,required)=>({type:'object',properties,required,additionalProperties:false})
const tools=[
  {name:'capabilities',description:'List local adapters, dependency presence and limits',inputSchema:schema({},[])},
  {name:'scene_pdf',description:'Inspect page structure, glyph identity and reading order',inputSchema:schema({input:name},['input'])},
  {name:'inspect_pdf',description:'Count pages and glyphs in a local PDF',inputSchema:schema({input:name},['input'])},
  {name:'convert_pdf',description:'Convert a local digital PDF and create a new PDF in the same directory',
    inputSchema:schema({input:name,output:name,mode:{type:'string',enum:['strict','adaptive','recompose']},
      engine:{type:'string',enum:['object','replay','auto']},template:{type:'string',enum:['mixed','headings']}},['input','output'])}
]
const send=data=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...data})+'\n')
let initialized=false

async function dispatch(message){
  const {id,method,params}=message??{}
  const error=(code,reason)=>send({id:id??null,error:{code,message:reason}})
  if(message?.jsonrpc!=='2.0'||typeof method!=='string')return error(-32600,'Invalid Request')
  if(id===undefined)return
  if(!['string','number'].includes(typeof id))return error(-32600,'Invalid ID')
  const reply=result=>send({id,result})
  if(method==='initialize'){
    initialized=true
    return reply({protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'caligura',version}})
  }
  if(method==='ping')return reply({})
  if(!initialized)return error(-32600,'Initialize first')
  if(method==='tools/list')return reply({tools})
  if(method!=='tools/call')return error(-32601,'Method not found')
  const tool=tools.find(t=>t.name===params?.name),args=params?.arguments
  if(!tool||!args||Object.keys(args).some(k=>!Object.hasOwn(tool.inputSchema.properties,k))||
    tool.inputSchema.required.some(k=>typeof args[k]!=='string'))return error(-32602,'Invalid arguments')
  try{
    if(tool.name==='capabilities'){
      const data=discover()
      return reply({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data})
    }
    const bytes=readInput(inWorkspace(root,args.input))
    const conversion=tool.name==='convert_pdf'
    const output=conversion?inWorkspace(root,args.output):null
    const job=await run({action:conversion?'convert':tool.name==='scene_pdf'?'scene':'inspect',bytes,options:{engine:args.engine,mode:args.mode,template:args.template}})
    if(output)publish(output,job.bytes)
    return reply({content:[{type:'text',text:JSON.stringify(job.report)}],structuredContent:job.report})
  }catch(e){
    return reply({isError:true,content:[{type:'text',text:e.code??e.message}]})
  }
}

process.stdin.setEncoding('utf8')
let pending=''
for await(const chunk of process.stdin){
  pending+=chunk
  if(pending.length>1024*1024)throw Error('MCP message limit')
  for(let pos;(pos=pending.indexOf('\n'))>=0;){
    const line=pending.slice(0,pos)
    pending=pending.slice(pos+1)
    try{await dispatch(JSON.parse(line))}
    catch{send({id:null,error:{code:-32700,message:'Parse error'}})}
  }
}
