import fs from 'node:fs/promises';
import path from 'node:path';
import {build} from 'esbuild';
import {root} from './project.mjs';

export async function prepareExports(){
 const common={absWorkingDir:root,bundle:true,write:false,metafile:true,platform:'browser',target:'es2022',legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'}};
 // Ship only the muxing API. Keep it outside the editor startup graph and exported code packages.
 const muxer=await build({...common,format:'esm',minify:true,stdin:{resolveDir:root,contents:
   "export {Output,BufferTarget,WebMOutputFormat,Mp4OutputFormat,EncodedPacket,EncodedVideoPacketSource} from 'mediabunny';"},
   banner:{js:'/*! Mediabunny 1.66.7 · MPL-2.0 · see mediabunny-license.txt for licence and source */'}});
 await fs.writeFile(path.join(root,'assets/video-muxer.js'),muxer.outputFiles[0].contents);
 const license=await fs.readFile(path.join(root,'licenses/mediabunny.txt'),'utf8');
 const installed=await fs.readFile(path.join(root,'node_modules/mediabunny/LICENSE'),'utf8');
 if(license.replaceAll('\r\n','\n')!==installed.replaceAll('\r\n','\n'))throw new Error('Check the tracked Mediabunny licence against the installed version.');
 await fs.writeFile(path.join(root,'assets/mediabunny-license.txt'),
   'Mediabunny 1.66.7 by Vanilagy. Bundled from unmodified package sources.\nSource: https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz\n\n'+license);
 const worker=await build({...common,entryPoints:['src/editor/mesh-worker.js'],format:'iife',minify:true});
 await fs.writeFile(path.join(root,'assets/mesh-worker.js'),worker.outputFiles[0].contents);
 const vanilla=await build({...common,entryPoints:['scripts/export-templates/entry.js'],format:'iife',globalName:'RibbonRuntime'});
 const react=await build({...common,entryPoints:['scripts/export-templates/react-entry.jsx'],format:'iife',globalName:'RibbonReact',jsx:'automatic'});
 const files={},dependencies={three:'0.187.0'},licenses={};
 for(const source of Object.keys(vanilla.metafile.inputs)){
  if(source.startsWith('src/'))files[source]=await fs.readFile(path.join(root,source),'utf8');
  else if(source.startsWith('node_modules/three/'))files[source.replace('node_modules/','vendor/')]=await fs.readFile(path.join(root,source),'utf8');
 }
 for(const source of Object.keys(react.metafile.inputs).filter(p=>p.includes('node_modules/'))){
  let folder=path.dirname(path.join(root,source));
  while(folder.startsWith(path.join(root,'node_modules'))){
   try{const pkg=JSON.parse(await fs.readFile(path.join(folder,'package.json'),'utf8'));if(pkg.name&&pkg.version){dependencies[pkg.name]=pkg.version;if(!licenses[pkg.name]){const names=await fs.readdir(folder),name=names.find(n=>/^licen[sc]e(?:\.|$)/i.test(n));if(!name&&pkg.name!=='@react-three/fiber')throw new Error('No licence for '+pkg.name);licenses[pkg.name]=await fs.readFile(name?path.join(folder,name):path.join(root,'licenses/react-three-fiber.txt'),'utf8');}break;}}catch(e){if(e.code!=='ENOENT')throw e;}folder=path.dirname(folder);
  }
 }
 const catalog={reactLock:await fs.readFile(path.join(root,'scripts/export-templates/react-package-lock.json'),'utf8'),version:1,engine:'0.187.0',files,dependencies,licenses,runtime:vanilla.outputFiles[0].text,react:react.outputFiles[0].text,reactSource:(await fs.readFile(path.join(root,'scripts/export-templates/Sculpture.jsx'),'utf8')).replace('../../src/','./src/')};
 const destination=path.join(root,'assets/export-runtime.json'),temporary=destination+'.'+process.pid+'.tmp';
 await fs.writeFile(temporary,JSON.stringify(catalog));await fs.rename(temporary,destination);
 return catalog;
}
if(process.argv[1]===new URL(import.meta.url).pathname){const c=await prepareExports();console.log('Prepared offline runtime catalog: '+Object.keys(c.files).length+' source modules; local Three/React bundles and licences.');}
