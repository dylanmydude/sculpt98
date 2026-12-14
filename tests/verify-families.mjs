import fs from 'node:fs';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {Vector3} from 'three';
import {originalFamilies as GEOMETRIES,MODIFIERS,defaults,gcd} from '../src/geometry/descriptors.js';
import {generateGeometry,geometryCapabilities} from '../src/geometry/generate.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectGeometry,addModifier} from '../src/configuration/geometry.js';
import {cloneConfiguration,parseConfiguration,serializeConfiguration} from '../src/configuration/schema.js';
import {createSculpture} from '../src/runtime/sculpture.js';
import {randomizeConfiguration} from '../src/random/seed.js';
import {createEditorState} from '../src/editor/state.js';
import {createLocalStore} from '../src/editor/storage.js';
import {noise} from '../src/geometry/noise.js';
const vectors=JSON.parse(fs.readFileSync(new URL('./fixtures/noise-v1.json',import.meta.url)));for(const v of vectors.vectors)assert(Math.abs(noise(...v.input)-v.expected)<1e-14,'Independent noise vector');
const base=createDefaultConfiguration(),timings={},key=v=>v.map(x=>Math.round(x*1e5)).join(','),digest=parts=>parts.map(p=>[p.id,Array.from(p.geometry.attributes.position.array)]);
let cases=0;
function inspect(document,{closed=true}={}){
 const start=performance.now(),parts=generateGeometry(document.sculpture.generator,document.sculpture.modifiers);const elapsed=performance.now()-start;
 const type=document.sculpture.generator.type;(timings[type]??=[]).push(elapsed);cases++;
 for(const {id,geometry:g} of parts){const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,idx=g.index;assert(p.count&&n.count===p.count&&uv.count===p.count,id);for(const a of [p,n,uv])assert([...a.array].every(Number.isFinite),id+' finite');for(let i=0;i<n.count;i++){const length=Math.hypot(n.getX(i),n.getY(i),n.getZ(i));assert(Math.abs(length-1)<1e-4,`${type} normal ${i}: ${length}`);}const edges=new Map(),a=new Vector3(),b=new Vector3(),c=new Vector3();let volume=0;
  for(let i=0;i<(idx?.count??p.count);i+=3){const ids=[0,1,2].map(k=>idx?idx.getX(i+k):i+k);assert(ids.every(x=>x>=0&&x<p.count));const vs=ids.map(id=>[p.getX(id),p.getY(id),p.getZ(id)]),keys=vs.map(key);a.fromArray(vs[0]);b.fromArray(vs[1]);c.fromArray(vs[2]);volume+=a.dot(b.clone().cross(c))/6;assert(b.sub(a).cross(c.sub(a)).length()>1e-10,`${type}: degenerate face ${i/3}`);for(let j=0;j<3;j++){const x=keys[j],y=keys[(j+1)%3],edge=x<y?x+'|'+y:y+'|'+x;const entry=edges.get(edge)??[0,0];entry[0]++;entry[1]+=x<y?1:-1;edges.set(edge,entry);}}
  if(closed){const bad=[...edges.values()].filter(([n,orientation])=>n!==2||orientation!==0);assert.equal(bad.length,0,`${type}: welded edge/manifold mismatch`);assert(volume>0,`${type}: outward winding volume=${volume}`);}
  else {assert([...edges.values()].some(([n])=>n===1),'Möbius boundary');assert([...edges.values()].every(([n])=>n<=2),'Möbius edge incidence');}
  g.dispose();
 }
 return elapsed;
}
for(const [type,d] of Object.entries(GEOMETRIES)){
 let document=selectGeometry(base,type);inspect(document,{closed:type!=='mobius'});
 for(let preset=0;preset<d.presets.length;preset++){const doc=selectGeometry(base,type,preset);inspect(doc,{closed:type!=='mobius'});assert.deepEqual(parseConfiguration(serializeConfiguration(doc)),doc);const runtime=createSculpture(doc);assert.deepEqual(runtime.capabilities().geometry.parts,geometryCapabilities(doc.sculpture.generator).parts);runtime.dispose();}
 for(const domain of ['params','resolution'])for(const [param,desc] of Object.entries(d[domain]))for(const value of desc.enum??[desc.min,desc.max]){const doc=cloneConfiguration(document);doc.sculpture.generator[domain][param]=value;if(type==='torus-knot'&&gcd(doc.sculpture.generator.params.p,doc.sculpture.generator.params.q)!==1){assert.throws(()=>cloneConfiguration(doc));continue;}inspect(doc,{closed:type!=='mobius'});}
 const max=cloneConfiguration(document);for(const [key,desc] of Object.entries(d.resolution))max.sculpture.generator.resolution[key]=desc.max;inspect(max,{closed:type!=='mobius'});
 for(const seed of [0,1,42,4294967295]){const randomized=randomizeConfiguration(document,'geometry',seed);assert.deepEqual(randomizeConfiguration(document,'geometry',seed),randomized);inspect(randomized,{closed:type!=='mobius'});}
}
for(const type of ['ribbon',...Object.keys(GEOMETRIES)]){
 const d=type==='ribbon'?base:selectGeometry(base,type),original=generateGeometry(d.sculpture.generator),reference=digest(original);for(const p of original)p.geometry.dispose();
 for(const modifier of Object.keys(MODIFIERS)){
  if(type==='mobius'&&modifier==='inflate'){assert.throws(()=>addModifier(d,modifier),/non-orientable/);continue;}
  const next=addModifier(d,modifier),parts=generateGeometry(next.sculpture.generator,next.sculpture.modifiers);assert.deepEqual(digest(parts),reference,`${type}/${modifier}: identity`);for(const p of parts)p.geometry.dispose();
 }
}
let d=addModifier(addModifier(selectGeometry(base,'cube'),'twist'),'bend');d.sculpture.modifiers[0].params.angle=1;d.sculpture.modifiers[1].params.angle=.6;const first=generateGeometry(d.sculpture.generator,d.sculpture.modifiers),same=generateGeometry(d.sculpture.generator,d.sculpture.modifiers);assert.deepEqual(digest(first),digest(same));d.sculpture.modifiers.reverse();const reverse=generateGeometry(d.sculpture.generator,d.sculpture.modifiers);assert.notDeepEqual(digest(first),digest(reverse));for(const p of [...first,...same,...reverse])p.geometry.dispose();
// Nonzero modifier compatibility, welded seams and preserved cube creases.
for(const type of ['ribbon',...Object.keys(GEOMETRIES)])for(const modifier of Object.keys(MODIFIERS)){
 if(type==='mobius'&&modifier==='inflate')continue;
 const doc=addModifier(type==='ribbon'?base:selectGeometry(base,type),modifier),m=doc.sculpture.modifiers[0];
 if('angle' in m.params)m.params.angle=.5;else if(modifier==='taper')m.params.end=.7;else if(modifier==='inflate')m.params.distance=.04;else if(modifier==='stretch')m.params.y=1.2;else m.params.amplitude=.08;
 inspect(doc,{closed:type!=='mobius'});
 const original=generateGeometry(doc.sculpture.generator),deformed=generateGeometry(doc.sculpture.generator,doc.sculpture.modifiers);
 for(let part=0;part<original.length;part++){const a=original[part].geometry.attributes.position,b=deformed[part].geometry.attributes.position,seams=new Map();for(let i=0;i<a.count;i++){const k=key([a.getX(i),a.getY(i),a.getZ(i)]),value=[b.getX(i),b.getY(i),b.getZ(i)];if(seams.has(k))assert(Math.hypot(...value.map((v,j)=>v-seams.get(k)[j]))<2e-5,type+'/'+modifier+' seam');else seams.set(k,value);}}
 for(const p of [...original,...deformed])p.geometry.dispose();
}
const hard=selectGeometry(base,'cube');hard.sculpture.generator.params.radius=0;const hardDoc=addModifier(hard,'twist');hardDoc.sculpture.modifiers[0].params.angle=.5;const hardParts=generateGeometry(hardDoc.sculpture.generator,hardDoc.sculpture.modifiers),g=hardParts[0].geometry,corner=new Map();let creases=0;for(let i=0;i<g.attributes.position.count;i++){const p=g.attributes.position,n=g.attributes.normal,k=key([p.getX(i),p.getY(i),p.getZ(i)]),v=new Vector3().fromBufferAttribute(n,i);if(corner.has(k)&&corner.get(k).dot(v)<.5)creases++;else corner.set(k,v);}assert(creases>0,'Hard cube edges retained');g.dispose();
const invalid=cloneConfiguration(d);invalid.sculpture.modifiers[1].id=invalid.sculpture.modifiers[0].id;assert.throws(()=>cloneConfiguration(invalid),/unique/);
for(const type of Object.keys(MODIFIERS)){const doc=addModifier(selectGeometry(base,'sphere'),type);for(const [param,descriptor] of Object.entries(MODIFIERS[type].params)){if(descriptor.enum)continue;for(const value of [descriptor.min,descriptor.max]){const test=cloneConfiguration(doc);test.sculpture.modifiers[0].params[param]=value;cloneConfiguration(test);const parts=generateGeometry(test.sculpture.generator,test.sculpture.modifiers);for(const {geometry:g} of parts){assert([...g.attributes.position.array,...g.attributes.normal.array].every(Number.isFinite));g.dispose();}test.sculpture.modifiers[0].params[param]=descriptor.max+1;assert.throws(()=>cloneConfiguration(test));}}}
const state=createEditorState(base);state.begin('shape');state.replace(selectGeometry(base,'star'));state.replace(selectGeometry(base,'cube'));state.commit();assert.equal(state.history.undo,1);state.undo();assert.deepEqual(state.document,base);state.redo();state.begin();state.replace(d);state.cancel();assert.equal(state.document.sculpture.generator.type,'cube');state.dispose();
const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};const store=createLocalStore(storage);store.load();assert(store.save(d,[{id:'old',name:'Legacy',document:base},{id:'new',name:'Modern',document:d}]).ok);const loaded=createLocalStore(storage).load();assert.deepEqual(loaded.value.document,d);assert.equal(loaded.value.presets[0].document.schemaVersion,'1.0.0');assert.equal(loaded.value.presets[1].document.schemaVersion,'1.1.0');

// Frozen streams are independent of modifier ordering and of other document domains.
const seeded=addModifier(addModifier(selectGeometry(base,'sphere'),'distortion'),'taper');
for(const seed of [0,1,42,4294967295]){
 const a=randomizeConfiguration(seeded,'modifiers',seed),b=randomizeConfiguration(seeded,'modifiers',seed);assert.deepEqual(a,b);assert.deepEqual(a.sculpture.generator,seeded.sculpture.generator);
 const reversed=cloneConfiguration(seeded);reversed.sculpture.modifiers.reverse();const c=randomizeConfiguration(reversed,'modifiers',seed);assert.deepEqual(a.sculpture.modifiers,[...c.sculpture.modifiers].reverse());
 const geometry=randomizeConfiguration(seeded,'geometry',seed);assert.deepEqual(geometry.sculpture.modifiers,seeded.sculpture.modifiers);
 const combined=randomizeConfiguration(randomizeConfiguration(geometry,'modifiers',seed),'appearance',seed);assert.deepEqual(combined,randomizeConfiguration(seeded,'complete',seed));
}
for(const [type,descriptor] of Object.entries(GEOMETRIES))for(const domain of ['params','resolution'])for(const [key,desc] of Object.entries(descriptor[domain])){const bad=selectGeometry(base,type);bad.sculpture.generator[domain][key]=desc.enum?'invalid':desc.max+1;assert.throws(()=>cloneConfiguration(bad));}
let capped=selectGeometry(base,'cube');for(let i=0;i<8;i++)capped=addModifier(capped,'twist');assert.throws(()=>addModifier(capped,'bend'));
const oldWithNew=selectGeometry(base,'sphere');oldWithNew.schemaVersion=oldWithNew.runtimeVersion='1.0.0';assert.throws(()=>cloneConfiguration(oldWithNew));
const exampleDocuments=JSON.parse(fs.readFileSync(new URL('../demo/geometries.json',import.meta.url)));for(const [key,example] of Object.entries(exampleDocuments)){cloneConfiguration(example);if(!key.startsWith('stack-')){const index=Number(key.slice(key.lastIndexOf('-')+1));assert.deepEqual(example,selectGeometry(base,example.sculpture.generator.type,index),'Standalone fixture drift');}}

console.log(JSON.stringify({cases,timings:Object.fromEntries(Object.entries(timings).map(([key,values])=>[key,{medianMs:[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)],maxMs:Math.max(...values)}])),noise:[noise(0,0,0,0),noise(.25,.5,.75,42),noise(-1.2,3.4,-5.6,4294967295)]},null,2));
console.log('PASS: geometry boundaries/presets/random seeds; manifold/winding/normals/UV; identity/order/determinism; versioned round trips, compatibility, mixed-version storage and history.');
