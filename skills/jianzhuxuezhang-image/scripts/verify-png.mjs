import fs from 'node:fs';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

// Verify CRCs and decode from the same in-memory copy as the returned hash.
const decode=String.raw`
import io,sys,warnings
from PIL import Image
warnings.simplefilter("error",Image.DecompressionBombWarning)
data=sys.stdin.buffer.read()
with Image.open(io.BytesIO(data),formats=["PNG"]) as im:
    im.verify()
with Image.open(io.BytesIO(data),formats=["PNG"]) as im:
    if im.n_frames != 1 or im.is_animated:
        raise ValueError("Expected one static PNG image")
    im.load()
`;
export function verifyPng(path) {
 const data=fs.readFileSync(path);
 if(data.length<45||!data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||
    !data.subarray(-12).equals(Buffer.from('0000000049454e44ae426082','hex')))
   throw Error('Missing PNG signature or complete IEND');
 const r=spawnSync('python',['-B','-X','utf8','-c',decode],{input:data,timeout:45000,windowsHide:true});
 if(r.error||r.status!==0){
   const dependency=r.error?.code==='ENOENT'||String(r.stderr).includes('ModuleNotFoundError');
   throw Error(dependency?'Need local Python with Pillow':'PNG could not be fully decoded or verified');
 }
 return {path,bytes:data.length,width:data.readUInt32BE(16),height:data.readUInt32BE(20),sha256:crypto.createHash('sha256').update(data).digest('hex')};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(verifyPng(process.argv[2]),null,2));}
 catch(e){console.error(e.message);process.exitCode=1;}
}
