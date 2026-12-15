import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
export const dist=path.join(root,'dist');
export function walk(directory){return fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(directory,entry.name)):[path.join(directory,entry.name)]);}

export function importsOf(source){
  const imports=[];
  for(const pattern of [
    /(?:^|[;\n])\s*import\s+(?:[^;]*?\bfrom\s*)?['"]([^'"]+)['"]/g,
    /(?:^|[;\n])\s*export\s+(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ])for(const match of source.matchAll(pattern))imports.push(match[1]);
  return [...new Set(imports)];
}
export function inspectProject(directory,{entries=['index.html','demo/index.html','demo/gallery.html','demo/animation.html','demo/studio.html','demo/help.html']}={}){
  directory=path.resolve(directory);const modules=new Set(),assets=new Set(),pages=new Map();
  function local(file){
    const resolved=path.resolve(file);
    if(!resolved.startsWith(directory+path.sep))throw new Error(`Reference outside project: ${file}`);
    if(!fs.existsSync(resolved)||!fs.statSync(resolved).isFile())throw new Error(`Missing asset/module: ${file}`);
    if(!fs.realpathSync(resolved).startsWith(fs.realpathSync(directory)+path.sep))throw new Error(`Symlink outside project: ${file}`);
    return resolved;
  }
  function relative(url,parent){
    if(/^(?:data:|#)/.test(url))return null;
    if(/^(?:[a-z]+:|\/\/|\/)/i.test(url))throw new Error(`Non-local runtime asset: ${url}`);
    return local(path.resolve(path.dirname(parent),decodeURIComponent(url.split(/[?#]/)[0])));
  }
  function asset(file){
    if(!file||assets.has(file))return;assets.add(file);
    if(file.endsWith('.css')){
      const css=fs.readFileSync(file,'utf8');
      for(const match of css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g))asset(relative(match[2],file));
      for(const match of css.matchAll(/@import\s+['"]([^'"]+)['"]/g))asset(relative(match[1],file));
    }
    if(file.endsWith('.json'))JSON.parse(fs.readFileSync(file,'utf8'));
  }
  function visit(file,map,htmlFile,visited){
    if(visited.has(file))return;visited.add(file);modules.add(file);
    const source=fs.readFileSync(file,'utf8');
    // Only literal dynamic imports are supported by the static native-module build.
    if(!file.includes(path.sep+'node_modules'+path.sep)&&!file.includes(path.sep+'vendor'+path.sep)&&/\bimport\s*\((?!\s*['"])/.test(source))throw new Error(`Nonliteral dynamic import: ${file}`);
    for(const specifier of importsOf(source)){
      let target;
      if(specifier.startsWith('.'))target=relative(specifier,file);
      else {
        const key=Object.keys(map).sort((a,b)=>b.length-a.length).find(k=>specifier===k||(k.endsWith('/')&&specifier.startsWith(k)));
        if(!key)throw new Error(`Unmapped module: ${specifier}`);
        target=relative(map[key]+specifier.slice(key.length),htmlFile);
      }
      if(!target)throw new Error(`Invalid module: ${specifier}`);visit(target,map,htmlFile,visited);
    }
    for(const match of source.matchAll(/new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g))asset(relative(match[1],file));
  }
  for(const entry of entries){
    const file=local(path.join(directory,entry)),html=fs.readFileSync(file,'utf8');pages.set(entry,html);
    const map=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1]??'{"imports":{}}').imports;
    const visited=new Set();
    // Check every owned source module, including modules not yet reachable from an entry.
    if(entry==='index.html')for(const owned of walk(path.join(directory,'src')))if(/\.m?js$/.test(owned))visit(owned,map,file,visited);
    for(const match of html.matchAll(/<script type="module" src="([^"]+)"/g))visit(relative(match[1],file),map,file,visited);
    for(const [,tag,attributes] of html.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)){
      for(const [,name,,url] of attributes.matchAll(/\s(src|href)\s*=\s*(["'])(.*?)\2/gi)){
        // HTTPS navigation is user-initiated. Every runtime resource must stay local.
        if(tag.toLowerCase()==='a'&&name.toLowerCase()==='href'&&url.startsWith('https://'))continue;
        asset(relative(url,file));
      }
    }
  }
  for(const name of ['aperture','petal','orbit','comparison'])asset(local(path.join(directory,'assets/captures',name+'.png')));
  return {html:pages.get('index.html'),pages,modules,assets};
}
