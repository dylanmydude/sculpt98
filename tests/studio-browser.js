import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DoubleSide} from 'three';
import {exhibit,exhibits} from '../demo/exhibits.js';
import {createRenderSession} from '../src/runtime/renderer.js';
import {createSculpture} from '../src/runtime/sculpture.js';
import {meshJobs} from '../src/editor/mesh-jobs.js';
import {generateGeometry} from '../src/geometry/generate.js';
import {mountEditor} from '../src/editor/editor.js';
import {selectFinish,selectMaterial,selectMode} from '../src/configuration/appearance.js';
import {createExportSnapshot,inspectExport,CODE_TARGETS} from '../src/exports/job.js';
import {exportCode,loadCatalog} from '../src/exports/code.js';
import {exportMesh} from '../src/exports/mesh.js';
import {exportPNG} from '../src/exports/png.js';
import {save} from './save-fixture.js';

const output=document.getElementById('results'),report={browser:navigator.userAgent,checks:[],metrics:{},assets:[]};
const show=()=>output.textContent=JSON.stringify(report,null,2);
const record=label=>{report.checks.push(label);show();};
const assert=(v,m)=>{if(!v)throw new Error(m);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const until=async f=>{for(let i=0;i<200;i++){if(f())return;await wait(25);}throw new Error('Timed out '+f);};
const size=192;
function pixels(s){
 const gl=s.renderer.getContext(),p=new Uint8Array(size*size*4);
 gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,p);
 assert(!gl.isContextLost()&&gl.getError()===gl.NO_ERROR,'Graphics failure');
 return p;
}
const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const families=['liquid','inflated','shell','gyroid','origami'];
const docs=['liquid-1','inflated-2','shell-1','gyroid-2','origami-2'].map(exhibit);
let editor,session;
try{
 const html=(await(await fetch('../index.html')).text()).replace('<head>','<head><base href="'+new URL('../',location.href)+'">').replace(/<script type="module" src="[^"]+"><\/script>/,'');
 const frame=document.createElement('iframe'),ready=new Promise(r=>frame.onload=r);
 frame.srcdoc=html;frame.style.cssText='width:1120px;height:700px';document.body.append(frame);await ready;
 const page=frame.contentDocument,win=frame.contentWindow,$=id=>page.getElementById(id);
 const change=(id,value,type='change')=>{$(id).value=value;$(id).dispatchEvent(new win.Event(type,{bubbles:true}));};
 const reduced=new EventTarget();reduced.matches=true;
 const saves=new Map(),storage={getItem:k=>saves.get(k)??null,setItem:(k,v)=>saves.set(k,v)};
 // Advance editor frames explicitly. A real worker can finish before the next
 // polling interval, especially after warming up, so synchronise at dispatch.
 let scheduled;
 const advance=()=>{const fn=scheduled;scheduled=null;fn?.(performance.now());};
 editor=mountEditor(page,{storage,reducedMotion:reduced,workers:true,
  requestFrame:fn=>{scheduled=fn;return 1;},cancelFrame:()=>scheduled=null});
 const {state}=editor,errors=[];
 window.addEventListener('error',e=>errors.push(e.message));
 win.addEventListener('error',e=>errors.push(e.message));
 change('geometry-family','liquid');change('geometry-source',5);
 assert(!$('geometry-params-radius5').parentNode.hidden&&$('geometry-params-radius2').parentNode.hidden,'Liquid source disclosure');
 change('geometry-params-count',3);assert($('geometry-source').value==='3','Source clamp');
 change('geometry-quality','export');assert(state.document.sculpture.generator.resolution.grid===48,'Grid selector');
 state.undo();assert($('geometry-quality').value==='standard','Undo quality');
 state.redo();change('geometry-params-radius3',.7);
 change('material-family','holographic');change('material-intensity',.66);
 change('geometry-family','origami');change('material-family','glass');
 assert(state.document.sculpture.material.type==='holographic'&&$('appearance-message').textContent.includes('open'),'Open surface guard');
 change('geometry-family','gyroid');change('modifier-type','inflate');$('modifier-add').click();
 assert($('geometry-message').textContent.includes('Inflate'),'Thin wall guard');
 change('geometry-quality','export');
 advance();assert(editor.diagnostics.meshJobs.pending,'Worker dispatched');
 change('geometry-params-frequency',.51);change('geometry-params-frequency',.38);
 advance();await until(()=>{advance();return editor.diagnostics.meshJobs.installed>0;});
 const sample=editor.session.sculpture,reference=createSculpture(state.document);
 for(const k of ['position','normal','uv'])assert(equal(sample.object.geometry.attributes[k].array,reference.object.geometry.attributes[k].array),'Worker parity '+k);
 assert(equal(sample.object.geometry.index.array,reference.object.geometry.index.array),'Index parity');reference.dispose();
 const builds=sample.diagnostics.geometryBuilds;
 assert(sample.object.geometry.attributes.position.array instanceof Float32Array,'Worker float buffer realm');
 assert(sample.object.geometry.index.array instanceof Uint16Array||sample.object.geometry.index.array instanceof Uint32Array,'Worker index realm');
 change('material-family','copper');change('material-coverage',.8);
 advance();assert(sample.document.sculpture.material.params.coverage===.8,'Copper edit');
 assert(sample.diagnostics.geometryBuilds===builds,'Appearance-only rebuild');
 for(const width of [390,768,1280]){
  frame.style.width=width+'px';await wait(60);assert(page.documentElement.scrollWidth<=width+2,'Responsive width '+width);
 }
 change('geometry-params-frequency',.49);
 advance();assert(editor.diagnostics.meshJobs.pending,'Worker dispatched');
 change('geometry-family','origami');advance();
 await wait(120);assert(!editor.diagnostics.pendingFrame&&sample.document.sculpture.generator.type==='origami','Demand idle after cancellation');
 report.metrics.worker=editor.diagnostics.meshJobs;
 assert(report.metrics.worker.cancelled===1&&report.metrics.worker.discarded===1,'Cancellation and stale rejection');
 assert(!errors.length,'Editor error '+errors[0]?.slice(0,160));
 record('Source controls, history, compatibility messages, responsive widths, worker parity, cancellation and idle');
 state.replace(docs[0],'Import');
 $('preset-name').value='Mercury';$('preset-create').click();
 editor.documents.flush();editor.dispose();
 const reload=new Promise(resolve=>frame.onload=resolve);frame.srcdoc=html;await reload;
 let pending;
 editor=mountEditor(frame.contentDocument,{storage,reducedMotion:reduced,requestFrame:cb=>{pending=cb;return 1;},cancelFrame:()=>pending=null});
 assert(editor.documents.presets.length===1&&editor.state.document.sculpture.generator.type==='liquid','Restore profile 1.4');
 assert(!editor.timeline.clock.playing,'Reduced motion');
 const references={};
 for(const d of docs){
  editor.state.replace(d,'Import');
  editor.session.resize(size,size,1);
  for(const time of [0,3]){
   editor.timeline.seek(time);pending(1000+time*1000);
   references[d.sculpture.generator.type+time]=pixels(editor.session);
  }
 }
 editor.dispose();frame.remove();
 record('Mixed controls, local preset, reload, reduced motion and ten editor references');

 const heavy=structuredClone(docs[3].sculpture);heavy.generator.resolution.grid=40;
 let done;
 const jobs=meshJobs(Worker,()=>done()),cost=[];
 try{
  for(let i=0;i<7;i++){
   heavy.generator.params.isovalue=(i-3)*.03;
   const ready=new Promise(resolve=>done=resolve),start=performance.now();
   assert(jobs.prepare(heavy,docs[0].sculpture)===null,'Expected worker');
   const sent=performance.now();await ready;
   const received=performance.now(),result=jobs.prepare(heavy,docs[0].sculpture)();
   const installed=performance.now(),direct=generateGeometry(heavy.generator),end=performance.now();
   assert(equal(result[0].geometry.attributes.position.array,direct[0].geometry.attributes.position.array),'Worker data');
   result[0].geometry.dispose();direct[0].geometry.dispose();
   cost.push({main:sent-start+installed-received,elapsed:installed-start,direct:end-installed});
  }
 }finally{jobs.dispose();}
 report.metrics.gyroid40=cost;
 const canvas=document.createElement('canvas');
 session=createRenderSession({canvas,configuration:docs[0]});session.resize(size,size,1);
 for(const item of exhibits){
  const d=exhibit(item.id);session.update(d);session.draw({time:0});
  const a=pixels(session);session.draw({time:3});const b=pixels(session);
  assert(!equal(a,b),'Still study '+item.id);
  session.draw({time:0});assert(equal(a,pixels(session)),'Non-repeatable study '+item.id);
 }
 record('All 15 studies show motion and exact repeat sampling');
 const staticDoc=exhibit('liquid-1');staticDoc.animation.tracks=[];
 const gl=session.renderer.getContext(),times={};
 for(const material of ['chrome','holographic','copper']){
  const d=selectMaterial(staticDoc,material);session.update(d);session.draw();gl.finish();
  const t=[];
  for(let i=0;i<15;i++){
   const start=performance.now();session.draw({time:i/10});
   gl.readPixels(96,96,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
   if(i>=4)t.push(performance.now()-start);
  }
  times[material]=t.sort((a,b)=>a-b);
 }
 report.metrics.draw192Ms=times;
 const memory=[];
 for(let i=0;i<3;i++){
  for(const d of docs){
   for(const mode of ['lit','clay','wireframe','normals','lit']){session.update(selectMode(d,mode));session.draw({time:1});}
  }
  gl.finish();memory.push(session.diagnostics.memory);
 }
 report.metrics.gpuCounters=memory;
 for(const key of ['geometries','textures'])assert(memory[2][key]<=memory[1][key]+1,'Leaked '+key);
 record('Warm render timing and bounded GPU resources after mode and material cycling');
 const catalog=await loadCatalog();
 for(const target of CODE_TARGETS)await save('m7-'+target,await exportCode(createExportSnapshot(docs[0],{target}),{catalog}));
 record('Five code packages generated');
 for(const [i,d] of docs.entries()){
  const family=families[i];
  session.update(d);
  for(const time of [0,3]){
   session.draw({time});const expected=pixels(session);
   assert(equal(references[family+time],expected),'Editor and independent runtime '+family+' '+time);
   const result=await exportPNG(createExportSnapshot(d,{target:'png',time,width:size,height:size}));
   const image=await createImageBitmap(result.image),copy=document.createElement('canvas');
   copy.width=copy.height=size;const ctx=copy.getContext('2d');ctx.drawImage(image,0,0);image.close();
   const actual=ctx.getImageData(0,0,size,size).data;
   assert(actual.every((v,j)=>v===expected[(191-Math.floor(j/768))*768+j%768]),family+' PNG time '+time);
   await save('m7-'+family+'-png-'+time,result);
  }
  const textured=selectFinish(d,i%2?'brushed':'hammered');
  for(const target of ['glb','gltf']){
   const opts={target,policy:'approximate',time:3};
   const pre=inspectExport(createExportSnapshot(textured,opts));
   assert(!pre.allowed&&pre.losses.some(e=>e.id==='studio'),'Consent');
   const result=await exportMesh(createExportSnapshot(textured,{...opts,acceptedLosses:pre.losses.map(e=>e.id)}));
   const fidelity=JSON.parse(result.files['fidelity.json']);
   const copper=textured.sculpture.material.type==='copper';
   assert(fidelity.entries.some(e=>e.id===(copper?'patina':'spectral-shader')),'Material representation');
   const data=result.files['sculpture.'+target],asset=await new GLTFLoader().parseAsync(target==='glb'?data.buffer:data,'');
   const runtime=createSculpture(textured),parts=[],textures=new Set(),materials=new Set();
   runtime.evaluate(3);runtime.object.traverse(o=>{if(o.isMesh)parts.push(o);});
   assert(asset.animations.length===1,'Portable transform clip');let n=0;
   asset.scene.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material,source=parts.find(p=>p.name===o.name);n++;
    assert(source&&m.normalMap&&m.roughnessMap,'Finish maps and identities '+family);
    if(copper)assert(m.map&&m.metalnessMap,'Patina PBR channels');
    if(family==='origami')assert(m.side===DoubleSide,'Back faces');
    for(const key of ['position','uv','normal'])assert(equal(o.geometry.attributes[key].array,source.geometry.attributes[key].array),family+' asset '+key);
    o.geometry.dispose();materials.add(m);for(const t of Object.values(m))if(t?.isTexture)textures.add(t);
   });
   assert(n===parts.length&&n===fidelity.geometry.parts,'Part count');
   for(const t of textures)t.dispose();for(const m of materials)m.dispose();runtime.dispose();
   await save('m7-'+family+'-'+target,result);
   report.assets.push({family,target,n,losses:fidelity.losses.map(e=>e.id),vertices:fidelity.geometry.vertices});
  }
  record(family+' exact time samples, GLB and glTF reload, maps, normals, UVs, parts and losses');
 }
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}
finally{editor?.dispose();session?.dispose();show();}
