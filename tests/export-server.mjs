// Local verification harness only. Receives generated fixture files and serves an independent origin.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {root} from '../scripts/project.mjs';
const directory=path.join(root,'.artifacts/m5'),port=3024;await fs.mkdir(directory,{recursive:true});
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.gltf':'model/gltf+json','.glb':'model/gltf-binary','.png':'image/png','.webm':'video/webm','.mp4':'video/mp4','.zip':'application/zip','.css':'text/css'};
http.createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:3017');res.setHeader('Access-Control-Allow-Headers','Content-Type');if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 try{
  if(req.method==='POST'&&req.url==='/fixtures'){
   if(req.headers.origin!=='http://127.0.0.1:3017')throw new Error('Unexpected origin');let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>128*1024**2)throw new Error('Too large');chunks.push(chunk);}const {name,files}=JSON.parse(Buffer.concat(chunks));if(!/^[a-z0-9-]{1,64}$/.test(name))throw new Error('Invalid fixture name');
   for(const [file,value] of Object.entries(files)){if(file.startsWith('/')||file.includes('\\')||file.split('/').some(p=>!p||p==='..'||p==='.'))throw new Error('Invalid path');const out=path.join(directory,name,file);await fs.mkdir(path.dirname(out),{recursive:true});await fs.writeFile(out,Buffer.from(value,'base64'));}res.end('Saved');return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD')throw new Error('Unsupported method');let relative=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);if(!relative||relative.endsWith('/'))relative+='index.html';const file=path.resolve(directory,relative);if(!file.startsWith(directory+path.sep)||relative.split('/').some(p=>p.startsWith('.')))throw new Error('Invalid path');const data=await fs.readFile(file);res.setHeader('Content-Security-Policy',"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src 'self' blob:");res.setHeader('Content-Type',types[path.extname(file)]??'application/octet-stream');if(/\.(mp4|webm)$/.test(file)){
    res.setHeader('Accept-Ranges','bytes');
    if(req.headers.range){
      const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      const start=Number(range?.[1]),end=range?.[2]?Math.min(Number(range[2]),data.length-1):data.length-1;
      if(!(start<=end)){res.writeHead(416,{'Content-Range':'bytes */'+data.length});return res.end();}
      res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+data.length,'Content-Length':end-start+1});
      return res.end(req.method==='HEAD'?undefined:data.subarray(start,end+1));
    }
  }
  res.setHeader('Content-Length',data.length);
  res.end(req.method==='HEAD'?undefined:data);
 }catch(error){res.writeHead(400);res.end(error.message);}
}).listen(port,'127.0.0.1',()=>console.log('Independent export fixtures: http://127.0.0.1:'+port+'/'));
