// CLI fixture generation calls the same adapter as the browser, with the built local catalog.
import fs from 'node:fs/promises';
import path from 'node:path';
import {prepareExports} from '../scripts/prepare-exports.mjs';
import {root} from '../scripts/project.mjs';
import {createExportSnapshot} from '../src/exports/job.js';
import {exportCode} from '../src/exports/code.js';
const catalog=await prepareExports(),directory=path.join(root,'.artifacts/m5');
const configuration=JSON.parse(await fs.readFile(path.join(directory,'three/configuration.json'),'utf8'));
for(const target of ['three','react','html','single-html','component']){
 const result=await exportCode(createExportSnapshot(configuration,{target,automatic:false}),{catalog});
 for(const [name,data] of Object.entries(result.files)){const file=path.join(directory,target,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,data);}
 await fs.writeFile(path.join(directory,target,'package.zip'),new Uint8Array(await result.blob.arrayBuffer()));
 console.log(target,result.blob.size+' bytes');
}
