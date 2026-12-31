import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {isAbsolute,parse} from 'node:path';
import {requirePage} from './require-page.mjs';
const url='https://www.jianzhuxuezhang.com/ai/banana_modifier/operate';
function requireOk(condition,reason){if(!condition)throw Error(reason)}
function normalized(k,v){
 requireOk(typeof v==='string'||(k==='count'&&Number.isInteger(v)),'missing '+k);
 let s=String(v).trim();
 if(k==='model')s=s.replace(/\s+new$/i,'').trim();
 if(k==='count')s=s.replace(/张$/,'');
 requireOk(s.length>0,'empty '+k);
 return s.toLowerCase();
}
// No browser, network, upload, or retry. References are ordered, opaque
// identities from independent upload confirmation and current readback.
export function review(r,now){
 const inspect={state:'review_original',automaticRetry:false};
 if(!r||r.status!=='prepared'||r.submittedAt||r.taskId||r.attempted||r.outputs)return inspect;
 try{
  requirePage(now.url,url);
  requireOk(r.requested?.channel==='站内模型'&&now.channel===r.requested.channel,'channel');
  requireOk(!r.requested.mode,'legacy mode');
  const cap=now.capabilities;
  for(const k of ['model','resolution','ratio','count']){
   const v=normalized(k,r.requested[k]);
   requireOk(v===normalized(k,now.actual?.[k]),'changed '+k);
   if(k==='model')requireOk(v===normalized(k,cap?.model),'wrong capability panel');
   else requireOk(Array.isArray(cap?.[k+'s'])&&cap[k+'s'].some(x=>normalized(k,x)===v),'not visible '+k);
  }
  requireOk(typeof r.prompt==='string'&&r.prompt.trim()&&r.prompt===now.prompt,'prompt');
  requireOk(Array.isArray(r.references)&&Array.isArray(now.sourceImages)&&r.references.length===now.sourceImages.length,'reference count');
  const ids=new Set();
  for(const [i,f] of r.references.entries()){
   requireOk(typeof f.id==='string'&&f.id.trim()&&!ids.has(f.id)&&f.id===now.sourceImages[i],'reference ID');
   ids.add(f.id);
   requireOk(typeof f.path==='string'&&typeof f.sha256==='string','missing reference');
   requireOk(isAbsolute(f.path)&&(process.platform!=='win32'||parse(f.path).root.length>1),'absolute reference path');
   requireOk(createHash('sha256').update(fs.readFileSync(f.path)).digest('hex')===f.sha256.toLowerCase(),'changed file');
  }
  return {state:'matches_readback',automaticRetry:false};
 }catch(e){
  return {state:'needs_review',reason:e.code?'input_or_file':e.message,automaticRetry:false};
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let result;
 try{result=review(...process.argv.slice(2,4).map(p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''))))}
 catch{result={state:'needs_review',reason:'input',automaticRetry:false}}
 console.log(JSON.stringify(result)); if(result.state!=='matches_readback')process.exitCode=1;
}
