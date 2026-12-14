import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exhibits,exhibit} from '../demo/exhibits.js';
import {targets} from '../src/animation/clip.js';
import {preset,makeTrack,vertexClip} from '../src/animation/author.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectMaterial} from '../src/configuration/appearance.js';
import {selectGeometry,addModifier} from '../src/configuration/geometry.js';
import {cloneConfiguration,migrateConfiguration,parseConfiguration,serializeConfiguration} from '../src/configuration/schema.js';
import {advancedFamilies,GEOMETRIES,MODIFIERS} from '../src/geometry/descriptors.js';
import {MATERIALS} from '../src/appearance/descriptors.js';
import {createSculpture} from '../src/runtime/sculpture.js';
import {randomizeConfiguration} from '../src/random/seed.js';
import {createLocalStore} from '../src/editor/storage.js';
import {createEditorState} from '../src/editor/state.js';
import {meshJobs} from '../src/editor/mesh-jobs.js';
import {createExportSnapshot,inspectExport,requireFidelity} from '../src/exports/job.js';

const base=createDefaultConfiguration();
const old=[base,selectGeometry(base,'cube'),selectMaterial(base,'gold'),preset(base,'spin')];
const complete=d=>parseConfiguration(serializeConfiguration(d));
function digest(runtime){
 const hash=createHash('sha256');
 runtime.object.traverse(({geometry:g})=>{
  for(const name of ['position','normal','uv']){
   const a=g.attributes[name].array;
   assert(a.every(Number.isFinite));hash.update(a);
  }
  if(g.index)hash.update(g.index.array);
 });
 return hash.digest('hex');
}
assert.equal(Object.keys(GEOMETRIES).length+1,16);
assert.equal(Object.keys(MATERIALS).length,11);
assert.equal(exhibits.length,15);
for(const input of old){
 assert.deepEqual(migrateConfiguration(complete(input)),input);
 for(const d of [selectGeometry(input,'gyroid'),selectMaterial(input,'holographic')]){
  assert.equal(d.schemaVersion,'1.4.0');assert.deepEqual(d.animation,input.animation);
  d.schemaVersion=d.runtimeVersion='1.3.0';assert.throws(()=>cloneConfiguration(d));
 }
}

let supported=0,rejected=0,bindings=0;
for(const [type,item] of Object.entries(advancedFamilies)){
 const d=selectGeometry(base,type),g=d.sculpture.generator;
 assert.deepEqual(g.resolution,item.quality.standard);
 assert.equal(item.presets.length,3);
 for(const domain of ['params','resolution'])for(const [k,f] of Object.entries(item[domain])){
  const bad=cloneConfiguration(d);bad.sculpture.generator[domain][k]=f.enum?'unknown':f.max+1;
  assert.throws(()=>cloneConfiguration(bad));
 }
 const paths=targets(d);
 for(const [k,f] of Object.entries(item.params)){
  const path='/sculpture/generator/params/'+k;
  assert.equal(paths.has(path),f.animatable&&!f.topology);
  if(!paths.has(path))continue;
  const animated=cloneConfiguration(d);
  makeTrack(animated,path,'smooth',[[0,f.min],[5,f.max],[10,f.min]]);
  const runtime=createSculpture(complete(animated));
  runtime.evaluate(0);const start=digest(runtime);
  runtime.evaluate(5);assert.notEqual(digest(runtime),start,path);
  runtime.evaluate(0);assert.equal(digest(runtime),start);runtime.dispose();bindings++;
 }
 assert.throws(()=>vertexClip(d,g),/sphere/);
 const invalid=preset(d,'spin');invalid.animation.tracks[0].target='/sculpture/generator/resolution/'+Object.keys(g.resolution)[0];
 assert.throws(()=>complete(invalid),/Incompatible/);
 if(type==='origami')assert.throws(()=>selectMaterial(d,'glass'),/open/);
 const ref=createSculpture(d),original=digest(ref);ref.dispose();
 for(const key of Object.keys(MODIFIERS)){
  if(key==='inflate'&&['origami','gyroid','shell'].includes(type)){
   assert.throws(()=>addModifier(d,key),/Inflate/);rejected++;continue;
  }
  const doc=addModifier(d,key),runtime=createSculpture(doc);
  assert.equal(digest(runtime),original);
  const p=doc.sculpture.modifiers[0].params;
  if(key==='bend'){p.angle=Number.MIN_VALUE;runtime.update(doc);assert.equal(digest(runtime),original);}
  const [field,amount]=({taper:['end',.75],inflate:['distance',.01],stretch:['x',1.1],distortion:['amplitude',.025]})[key]??['angle',.36];
  p[field]=amount;runtime.update(doc);assert.notEqual(digest(runtime),original);
  makeTrack(doc,'/sculpture/modifiers/0/params/'+field,'linear',[[0,amount],[10,amount*.9]]);
  runtime.update(doc);runtime.evaluate(4);const expected=digest(runtime);
  runtime.evaluate(8);runtime.evaluate(4);assert.equal(digest(runtime),expected);
  runtime.dispose();supported++;
 }
 for(const material of ['copper','holographic']){
  const picked=selectMaterial(d,material);
  for(const seed of [0,42,4294967295]){
   const a=randomizeConfiguration(picked,'complete',seed);
   assert.deepEqual(a,randomizeConfiguration(complete(picked),'complete',seed));
   const b=randomizeConfiguration(picked,'geometry',seed);
   assert.deepEqual(b.sculpture.material,picked.sculpture.material);
   assert.deepEqual(b.sculpture.generator,a.sculpture.generator);
   const one=createSculpture(a),two=createSculpture(complete(a));
   assert.equal(digest(one),digest(two));one.dispose();two.dispose();
  }
 }
}
const docs=exhibits.map(e=>exhibit(e.id));
for(const d of docs){
 const a=createSculpture(d),b=createSculpture(complete(d));
 for(const t of [0,3,6,3]){
  assert.deepEqual(a.evaluate(t),b.evaluate(t));
  assert.equal(digest(a),digest(b));
 }
 assert.equal(a.diagnostics.parts,a.capabilities().geometry.parts.length);
 assert.deepEqual(a.document,d);a.dispose();b.dispose();
 const snap=createExportSnapshot(d,{target:'glb',policy:'approximate'});
 assert.throws(()=>requireFidelity(snap));
 const report=inspectExport(snap);
 assert.equal(report.losses.some(e=>e.id==='spectral-shader'),d.sculpture.material.type==='holographic');
 if(d.sculpture.material.type==='holographic'){
  const partial=report.losses.map(e=>e.id).filter(id=>id!=='spectral-shader');
  assert(!inspectExport(createExportSnapshot(d,{...snap.options,acceptedLosses:partial})).allowed);
 }
}
const state=createEditorState(base),storage=new Map();
state.begin();for(const d of docs)state.replace(d);state.commit();
assert.equal(state.history.undo,1);state.undo();assert.deepEqual(state.document,base);
state.redo();assert.deepEqual(state.document,docs.at(-1));state.dispose();
const local={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
const library=[...old,...docs].map((document,i)=>({id:'id-'+i,name:'Study '+i,document}));
assert(createLocalStore(local).save(docs[0],library).ok);
assert.deepEqual(createLocalStore(local).load().value.presets,library);

// Model a stale postMessage, cancellation, a late event after termination and a blocked Worker.
const pool=[];
class WorkerStub{constructor(){pool.push(this);}postMessage(){}terminate(){this.terminated=true;}}
const q=meshJobs(WorkerStub,()=>{}),s=selectGeometry(base,'gyroid').sculpture;
s.generator.resolution.grid=40;
assert.equal(q.prepare(s,base.sculpture),null);
s.generator.params.isovalue=.2;q.prepare(s,base.sculpture);
pool[0].onmessage({data:[]});assert.equal(q.diagnostics.discarded,1);
q.prepare(base.sculpture,s);assert(pool[0].terminated);pool[0].onmessage({data:[]});
assert.equal(q.diagnostics.installed,0);assert.equal(q.diagnostics.cancelled,1);
q.prepare(s,base.sculpture);pool[1].onerror({preventDefault(){}});
assert.equal(q.prepare(s,base.sculpture),undefined);q.dispose();
console.log('PASS: 16 geometries, 11 materials, 15 portable studies, '+bindings+' shape bindings, '+supported+' modifier pairs, '+rejected+' exclusions, migration, history, storage, independent seeds, stale jobs and fallback.');
