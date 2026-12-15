import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {root,inspectProject,walk} from './project.mjs';
import {configurationSchema,studioSchema,appearanceSchema,animationSchema,advancedSchema} from '../src/configuration/definition.js';

const {prepareExports}=await import('./prepare-exports.mjs');
await prepareExports();
let files=0;
for(const directory of ['src','scripts','tests','demo'])for(const file of walk(path.join(root,directory))){
  if(!/\.(?:js|mjs)$/.test(file))continue;
  execFileSync(process.execPath,['--check',file],{stdio:'pipe'});files++;
}
const schema=JSON.parse(fs.readFileSync(path.join(root,'schemas/configuration-v1.schema.json'),'utf8'));
if(JSON.stringify(schema)!==JSON.stringify(configurationSchema))throw new Error('Published schema differs from executable schema definition');
if(JSON.stringify(JSON.parse(fs.readFileSync(path.join(root,'schemas/configuration-v1.1.schema.json'),'utf8')))!==JSON.stringify(studioSchema))throw new Error('M3 schema drift');
if(JSON.stringify(JSON.parse(fs.readFileSync(path.join(root,'schemas/configuration-v1.2.schema.json'),'utf8')))!==JSON.stringify(appearanceSchema))throw new Error('M4 schema drift');
if(JSON.stringify(JSON.parse(fs.readFileSync(path.join(root,'schemas/configuration-v1.3.schema.json'),'utf8')))!==JSON.stringify(animationSchema))throw new Error('M6 schema drift');
if(JSON.stringify(JSON.parse(fs.readFileSync(path.join(root,'schemas/configuration-v1.4.schema.json'),'utf8')))!==JSON.stringify(advancedSchema))throw new Error('M7 schema drift');
const {modules,assets}=inspectProject(root,{entries:['index.html','demo/index.html','tests/browser.html','tests/documents.html','tests/popups.html','tests/geometry.html','tests/gallery.html','demo/gallery.html','demo/animation.html','tests/appearance.html','tests/appearance-bake.html','tests/appearance-lifecycle.html','tests/appearance-surfaces.html','tests/exports.html','tests/export-image.html','tests/export-ui.html','tests/animation.html','demo/studio.html','demo/help.html','tests/studio.html','tests/video.html','tests/release.html','tests/tangents.html','tests/random.html','tests/random-gallery.html']});
const standalone=inspectProject(root,{entries:['demo/index.html','demo/studio.html']});
if([...standalone.modules].some(file=>file.includes(path.join('src','editor'))||file.endsWith('/captures.js')))throw new Error('Standalone demo depends on editor');
for(const file of modules){
  if(!file.includes(path.join('src','runtime'))&&!file.includes(path.join('src','configuration')))continue;
  const source=fs.readFileSync(file,'utf8');
  if(/from\s+['"][^'"]*editor\//.test(source))throw new Error(`Runtime/configuration imports editor: ${file}`);
}
console.log(`PASS: ${files} recursive JavaScript syntax checks; ${modules.size} modules, ${assets.size} assets (including CSS fonts/JSON), editor/demo/test entries, independent demo graph; published schema matches.`);
