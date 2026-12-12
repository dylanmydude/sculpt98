import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {root,inspectProject} from './project.mjs';

let files=0;
for(const directory of ['src','scripts','tests'])for(const name of fs.readdirSync(path.join(root,directory))){
  const file=path.join(root,directory,name);
  if(!/\.(?:js|mjs)$/.test(name))continue;
  execFileSync(process.execPath,['--check',file],{stdio:'pipe'});files++;
  const source=fs.readFileSync(file,'utf8');
  if(/(?:\/veryspecial\/|file:\/\/|\.\.\/\.\.\/)/.test(source))throw new Error(`External project path in ${file}`);
}
const {modules}=inspectProject(root);
console.log(`PASS: ${files} JavaScript syntax checks; ${modules.size} local modules and all static assets resolve independently.`);
