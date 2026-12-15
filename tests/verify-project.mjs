import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {inspectProject,importsOf} from '../scripts/project.mjs';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ribbon-check-'));
const write=(name,text='')=>{fs.mkdirSync(path.dirname(path.join(root,name)),{recursive:true});fs.writeFileSync(path.join(root,name),text);};
try{
  write('index.html','<link href="./style.css"><script type="module" src="./src/main.js"></script>');write('style.css','@font-face {src:url("./font.woff")}');write('font.woff');
  write('src/main.js',"import './nested/child.js';\nconst load=()=>import( './nested/child.js' );\nconst data=new URL('../data.json',import.meta.url);");write('src/nested/child.js','export const x=1;');write('data.json','{}');
  for(const name of ['aperture','petal','orbit','comparison'])write(`assets/captures/${name}.png`);
  const check=()=>inspectProject(root,{entries:['index.html']});assert.equal(check().modules.size,2);
  const html=check().html;
  write('index.html',html+'<a href="https://example.org/" target="_blank" rel="noopener noreferrer">Repository</a>');
  assert.equal(check().modules.size,2);
  for(const tag of ['<script src="https://example.org/script.js"></script>',"<link rel='stylesheet' href='https://example.org/style.css'>",'<img src="https://example.org/icon.png">']){
    write('index.html',html+tag);
    assert.throws(check,/Non-local runtime asset/);
  }
  write('index.html',html+'<a href="./missing.html">Missing</a>');
  assert.throws(check,/Missing asset/);
  write('index.html',html);
  assert.deepEqual(importsOf("export {x} from './x.js';\nimport './y.js';\nimport( './z.js' );"),['./y.js','./x.js','./z.js']);
  for(const [name,broken]of [['src/nested/child.js',"import './missing.js';"],['src/unreachable.js',"import './missing.js';"],['style.css','body {background:url(./missing.png)}'],['style.css','@import "./missing.css";'],['data.json','{bad'],['src/nested/child.js','import(variable);'],['src/nested/child.js',"import '../../../../../outside.js';"]]){
    const file=path.join(root,name),previous=fs.existsSync(file)?fs.readFileSync(file):null;write(name,broken);assert.throws(check,undefined,name);if(previous)fs.writeFileSync(file,previous);else fs.unlinkSync(file);
  }
  fs.unlinkSync(path.join(root,'font.woff'));assert.throws(check,/Missing/);write('font.woff');
  fs.symlinkSync('/etc/hosts',path.join(root,'escape.js'));write('src/nested/child.js',"import '../../escape.js';");assert.throws(check,/Symlink/);
  console.log('PASS: nested/unreachable imports, literal dynamic imports, CSS fonts/imports, JSON assets, missing paths and symlink containment.');
}finally{fs.rmSync(root,{recursive:true,force:true});}
