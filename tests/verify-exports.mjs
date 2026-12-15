import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectMaterial,selectFinish,selectEnvironment} from '../src/configuration/appearance.js';
import {createExportSnapshot,inspectExport,requireFidelity} from '../src/exports/job.js';
import {zipFiles,fileManifest,safePath} from '../src/exports/files.js';
import {singleHTML,codePreview} from '../src/exports/code.js';
const original=createDefaultConfiguration(),before=JSON.stringify(original);
for(const target of ['three','react','html','single-html','component','png','glb','gltf']){
 const snapshot=createExportSnapshot(original,{target});assert(Object.isFrozen(snapshot.configuration.sculpture));assert.equal(JSON.stringify(original),before);assert.equal(inspectExport(snapshot).allowed,!['glb','gltf'].includes(target));assert.throws(()=>{snapshot.options.target='other';});
}
for(const options of [{target:'unknown'},{width:0},{height:4097},{time:NaN},{duration:61},{policy:'anything'}])assert.throws(()=>createExportSnapshot(original,options));
let d=selectEnvironment(selectFinish(selectMaterial(original,'gold'),'brushed'),'softbox');const snapshot=createExportSnapshot(d,{target:'glb',policy:'approximate'}),losses=inspectExport(snapshot).losses.map(e=>e.id);assert.throws(()=>requireFidelity(snapshot));assert(requireFidelity(createExportSnapshot(d,{target:'glb',policy:'approximate',acceptedLosses:losses})).allowed);assert(requireFidelity(createExportSnapshot(original,{target:'gltf',policy:'geometry-only'})).allowed);
for(const path of ['../a','/root','x/../a','x\\a','a//b','C:secret'])assert.throws(()=>safePath(path));
const files={'hello.txt':'Hello','nested/test.bin':new Uint8Array([0,1,255])},manifest=await fileManifest(files);assert.equal(manifest[0].sha256,'185f8db32271fe25f561a6fc938b2e264306ec304eda518007d1764826381969');
const zip=await zipFiles(files),data=new DataView(await zip.arrayBuffer());assert.equal(data.getUint32(0,true),0x04034b50);assert.equal(data.getUint32(data.byteLength-22,true),0x06054b50);
const cancel=new AbortController();cancel.abort();await assert.rejects(zipFiles(files,{signal:cancel.signal}),{name:'AbortError'});
const mid=new AbortController();await assert.rejects(zipFiles(files,{signal:mid.signal,progress:()=>mid.abort()}),{name:'AbortError'});
const c=JSON.parse(await fs.readFile(new URL('../assets/export-runtime.json',import.meta.url),'utf8'));assert(c.runtime.includes('mountSculpture'));assert(c.react.includes('SculptureCanvas'));assert(!Object.keys(c.files).some(p=>p.includes('/editor/')||p.includes('/exports/')));assert(c.licenses['@react-three/fiber']);
d.metadata.name='</script><script>alert(1)</script>';const html=singleHTML(createExportSnapshot(d),c);
assert(html.includes('<title>Sculpt98')&&html.includes('RibbonRuntime.mountSculpture'));
assert.equal(JSON.parse(c.reactLock).name,'sculpt98-consumer');
assert(!html.includes(d.metadata.name));assert(!/(?:src|href)=["']https?:/.test(html));assert(codePreview(createExportSnapshot(d,{target:'react'})).includes('SculptureCanvas'));
console.log('PASS: export snapshots, strict/explicit fidelity, target/bounds checks, ZIP/manifest hashes, cancellation, source graph and HTML escaping.');
