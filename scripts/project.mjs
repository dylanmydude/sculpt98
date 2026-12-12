import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
export const dist=path.join(root,'dist');

// The existing app uses static native ES modules. Follow their literal imports
// without executing them, retaining Three's own relative module structure.
export function importsOf(source){
  const imports=[];
  for(const pattern of [
    /(?:^|\n)\s*import\s+(?:[^;]*?\bfrom\s*)?['"]([^'"]+)['"]/g,
    /(?:^|\n)\s*export\s+(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ])for(const match of source.matchAll(pattern))imports.push(match[1]);
  return [...new Set(imports)];
}

export function inspectProject(directory){
  const html=fs.readFileSync(path.join(directory,'index.html'),'utf8');
  const map=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const entries=[...html.matchAll(/<script type="module" src="([^"]+)"/g)].map(m=>m[1]);
  const modules=new Set();
  function resolve(specifier,parent){
    let file;
    if(specifier.startsWith('.'))file=path.resolve(path.dirname(parent),specifier);
    else {
      const key=Object.keys(map).sort((a,b)=>b.length-a.length).find(k=>specifier===k||(k.endsWith('/')&&specifier.startsWith(k)));
      if(!key)throw new Error(`Unmapped module: ${specifier}`);
      file=path.resolve(directory,map[key]+specifier.slice(key.length));
    }
    const real=fs.realpathSync(file);
    if(!real.startsWith(path.resolve(directory)+path.sep))throw new Error(`Module outside project: ${specifier}`);
    return file;
  }
  function visit(file){
    if(modules.has(file))return;modules.add(file);
    for(const specifier of importsOf(fs.readFileSync(file,'utf8')))visit(resolve(specifier,file));
  }
  for(const entry of entries)visit(path.resolve(directory,entry));
  for(const match of html.matchAll(/(?:src|href)="([^"]+)"/g)){
    if(/^(?:#|https?:)/.test(match[1]))continue;
    if(!fs.existsSync(path.resolve(directory,match[1])))throw new Error(`Missing asset: ${match[1]}`);
  }
  for(const name of ['aperture','petal','orbit','comparison']){
    if(!fs.existsSync(path.join(directory,'assets/captures',name+'.png')))throw new Error(`Missing fallback: ${name}`);
  }
  return {html,modules};
}
