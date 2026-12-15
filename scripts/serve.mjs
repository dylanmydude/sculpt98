import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {prepareExports} from './prepare-exports.mjs';
import {root,dist} from './project.mjs';

const args=process.argv.slice(2),preview=args.includes('--preview');
const portFlag=args.find(value=>value.startsWith('--port='));
const port=Number(portFlag?.split('=')[1]??(args.includes('--port')?args[args.indexOf('--port')+1]:process.env.PORT)??(preview?3006:3005));
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT / --port must be an integer from 1 to 65535.');
if(!preview)await prepareExports();
const base=preview?dist:root;
const prefix=args.find(arg=>arg.startsWith('--base='))?.slice(7)??'/';
if(!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(prefix)||(!preview&&prefix!=='/'))throw Error('Use --base=/subdirectory/ with preview.');
if(!fs.existsSync(path.join(base,'index.html')))throw new Error('Run npm run build before npm run preview.');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.woff':'font/woff','.woff2':'font/woff2'};
const allowed=preview?['src/','assets/','demo/','schemas/','vendor/three/']:['src/','assets/','demo/','schemas/','tests/','node_modules/three/'];
const server=http.createServer((req,res)=>{
  let url,relative;
  try{url=new URL(req.url,`http://127.0.0.1:${port}`);if(!url.pathname.startsWith(prefix)){res.writeHead(404);return res.end('Not found');}
    relative=decodeURIComponent(url.pathname.slice(prefix.length))||'index.html';if(relative.endsWith('/'))relative+='index.html';}
  catch{res.writeHead(400);return res.end('Invalid URL');}
  if(!preview&&req.method==='POST'&&url.pathname==='/capture'){
    const name=url.searchParams.get('name');
    if(!['aperture','petal','orbit','comparison'].includes(name)){res.writeHead(400);return res.end('Unknown capture');}
    const chunks=[];let size=0;
    req.on('data',part=>{size+=part.length;if(size>12e6)req.destroy();else chunks.push(part);});
    req.on('end',()=>{
      const png=Buffer.concat(chunks);
      if(!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){res.writeHead(400);return res.end('Expected PNG');}
      try{fs.writeFileSync(path.join(root,'assets/captures',name+'.png'),png);res.end('Saved');}
      catch{res.writeHead(500);res.end('Could not save capture');}
    });
    return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end('Method not allowed');}
  const file=path.resolve(base,relative);
  if(!file.startsWith(base+path.sep)||relative.split('/').some(part=>part.startsWith('.'))||
    (!['index.html','THREE-LICENSE.txt'].includes(relative)&&!allowed.some(prefix=>relative.startsWith(prefix)))||
    !fs.existsSync(file)||!fs.statSync(file).isFile()||!fs.realpathSync(file).startsWith(fs.realpathSync(base)+path.sep)){res.writeHead(404);return res.end('Not found');}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-cache');
  if(req.method==='HEAD')return res.end();
  fs.createReadStream(file).pipe(res);
});
server.on('error',error=>{console.error(`${error.code}: unable to use port ${port}. Choose PORT or --port.`);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log(`Sculpt98 ${preview?'static preview':'development'}: http://127.0.0.1:${port}${prefix}`));
