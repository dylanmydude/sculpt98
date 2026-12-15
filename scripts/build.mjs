import fs from 'node:fs/promises';
import path from 'node:path';
import {prepareExports} from './prepare-exports.mjs';
import {root,dist,inspectProject} from './project.mjs';

await prepareExports();
const {pages,modules}=inspectProject(root);
await fs.rm(dist,{recursive:true,force:true});
await fs.mkdir(dist,{recursive:true});
for(const folder of ['src','demo','schemas'])await fs.cp(path.join(root,folder),path.join(dist,folder),{recursive:true});
// Ship only runtime assets. README images and local captures stay out of the static site.
for(const file of [
  'sculpture.svg','wordmark.svg','export-runtime.json','mesh-worker.js','video-muxer.js','mediabunny-license.txt',
  'captures/aperture.png','captures/petal.png','captures/orbit.png','captures/comparison.png',
])await fs.cp(path.join(root,'assets',file),path.join(dist,'assets',file));
for(const file of modules){
  const relative=path.relative(root,file);
  if(!relative.startsWith('node_modules/three/'))continue;
  const destination=path.join(dist,relative.replace('node_modules/','vendor/'));
  await fs.mkdir(path.dirname(destination),{recursive:true});await fs.copyFile(file,destination);
}
await fs.copyFile(path.join(root,'THREE-LICENSE.txt'),path.join(dist,'THREE-LICENSE.txt'));
for(const [entry,html] of pages)await fs.writeFile(path.join(dist,entry),html
  .replaceAll('node_modules/three/','vendor/three/')
  .replace('name="capture-mode" content="server"','name="capture-mode" content="download"'));
const exported=inspectProject(dist);
console.log(`Static export: dist/ — ${exported.modules.size} self-contained ES modules, editor + demo and all assets resolved.`);
