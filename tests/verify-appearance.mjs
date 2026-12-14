import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {MATERIALS,FINISHES,ENVIRONMENTS} from '../src/appearance/descriptors.js';
import {finishPixels,createFinishMaps} from '../src/appearance/finishes.js';
import {appearanceCapabilities} from '../src/appearance/capabilities.js';
import {createDefaultConfiguration,applyLegacyPreset} from '../src/configuration/legacy.js';
import {selectGeometry} from '../src/configuration/geometry.js';
import {selectMaterial,selectFinish,selectEnvironment,selectBackground,selectMode,promoteAppearance,appearanceRecipe} from '../src/configuration/appearance.js';
import {cloneConfiguration,parseConfiguration,serializeConfiguration,migrateConfiguration} from '../src/configuration/schema.js';
import {randomizeConfiguration} from '../src/random/seed.js';
import {createSculpture} from '../src/runtime/sculpture.js';
import {GEOMETRIES} from '../src/geometry/descriptors.js';
import {createEditorState} from '../src/editor/state.js';
import {createLocalStore} from '../src/editor/storage.js';
import {appearanceExamples} from '../demo/appearance-examples.js';
const hash=a=>createHash('sha256').update(a).digest('hex'),base=createDefaultConfiguration();let cases=0;
for(const old of [base,selectGeometry(base,'cube')]){assert.deepEqual(migrateConfiguration(old),old);assert.deepEqual(parseConfiguration(serializeConfiguration(old)),old);}
for(const [type,item] of Object.entries(MATERIALS)){
 for(let i=0;i<item.presets.length;i++){const d=selectMaterial(base,type,i);assert.deepEqual(parseConfiguration(serializeConfiguration(d)),d);cases++;}
 for(const [key,descriptor] of Object.entries(item.params))for(const value of descriptor.format==='color'?['#000000','#ffffff']:[descriptor.min,descriptor.max]){const d=selectMaterial(base,type);d.sculpture.material.params[key]=value;if(key==='filmMin')d.sculpture.material.params.filmMax=Math.max(value,d.sculpture.material.params.filmMax);if(key==='filmMax')d.sculpture.material.params.filmMin=Math.min(value,d.sculpture.material.params.filmMin);cloneConfiguration(d);const runtime=createSculpture(d);runtime.dispose();cases++;d.sculpture.material.params[key]=descriptor.format==='color'?'red':descriptor.max+1;assert.throws(()=>cloneConfiguration(d));}
}
for(const type of ['ribbon',...Object.keys(GEOMETRIES)]){
 const d=type==='ribbon'?base:selectGeometry(base,type),runtime=createSculpture(d),geometry=runtime.object.geometry,parts=runtime.diagnostics.parts;
 for(const material of Object.keys(MATERIALS)){
  if(['origami','mobius'].includes(type)&&material==='glass'){assert.throws(()=>selectMaterial(d,material),/closed surface/);continue;}
  for(const finish of Object.keys(FINISHES)){const next=selectFinish(selectMaterial(d,material),finish);runtime.update(next);assert.equal(runtime.object.geometry,geometry);assert.equal(runtime.diagnostics.geometryBuilds,1);assert.equal(runtime.diagnostics.parts,parts);assert.deepEqual(runtime.document,next);assert.equal(runtime.baseMaterial.type,'MeshPhysicalMaterial');cases++;}
 }
 runtime.dispose();runtime.dispose();
}
const vectors=JSON.parse(fs.readFileSync(new URL('./fixtures/finish-v1.json',import.meta.url)));
for(const [type,descriptor] of Object.entries(FINISHES)){
 const d=selectFinish(selectMaterial(base,'chrome'),type);for(const [key,desc] of Object.entries(descriptor.params))for(const value of [desc.min,desc.max]){const v=cloneConfiguration(d);v.sculpture.finish.params[key]=value;cloneConfiguration(v);v.sculpture.finish.params[key]=desc.max+1;assert.throws(()=>cloneConfiguration(v));}
 if(type==='polished')continue;
 const a=finishPixels(type,1),b=finishPixels(type,1),c=finishPixels(type,2);assert.deepEqual(a,b);assert.notDeepEqual(a.normal,c.normal);assert.equal(hash(a.normal),vectors[type].normal);assert.equal(hash(a.roughness),vectors[type].roughness);
 for(let i=0;i<a.normal.length;i+=4){const xyz=[0,1,2].map(k=>a.normal[i+k]/255*2-1);assert(Math.abs(Math.hypot(...xyz)-1)<.014);assert.equal(a.normal[i+3],255);assert.equal(a.roughness[i],a.roughness[i+1]);}
 const maps=createFinishMaps(d.sculpture.finish);assert.equal(maps.normal.colorSpace,'');assert.equal(maps.normal.flipY,false);assert.equal(maps.bytes,524288);maps.dispose();
 d.sculpture.finish.params.intensity=0;assert.equal(createFinishMaps(d.sculpture.finish).normal,null);
}
let d=selectFinish(selectMaterial(selectEnvironment(base,'softbox'),'gold'),'brushed'),runtime=createSculpture(d);const saved=cloneConfiguration(d),physical=runtime.baseMaterial,geometry=runtime.object.geometry;for(const mode of ['clay','wireframe','normals','lit']){const next=selectMode(d,mode);runtime.update(next);assert.deepEqual(next.sculpture,d.sculpture);assert.equal(runtime.baseMaterial,physical);assert.equal(runtime.object.geometry,geometry);}assert.equal(runtime.object.material,physical);runtime.dispose();
for(const type of Object.keys(MATERIALS)){if(type==='glass'&&d.sculpture.generator.type==='mobius')continue;assert.deepEqual(selectMaterial(d,type).sculpture.finish,d.sculpture.finish);assert.deepEqual(selectMaterial(d,type).lighting,d.lighting);}
for(const type of Object.keys(FINISHES))assert.deepEqual(selectFinish(d,type).sculpture.material,d.sculpture.material);
for(const type of ['legacy-studio',...Object.keys(ENVIRONMENTS)]){const v=selectEnvironment(d,type);assert.deepEqual(v.sculpture,d.sculpture);assert.deepEqual(parseConfiguration(serializeConfiguration(v)),v);}
for(const type of ['solid','gradient','environment','transparent'])cloneConfiguration(selectBackground(d,type));
for(const id of ['oil','pearl','neutral']){const a=appearanceRecipe(d,id),b=applyLegacyPreset(base,'material',id);assert.deepEqual(a.sculpture.material,b.sculpture.material);assert.deepEqual(a.lighting,b.lighting);assert.deepEqual(a.render,b.render);assert.deepEqual(a.sculpture.finish,b.sculpture.finish);}
assert.equal(appearanceRecipe(base,'brushed-aluminium').sculpture.finish.type,'brushed');
for(const seed of [0,1,42,4294967295]){const all=randomizeConfiguration(d,'appearance',seed);assert.deepEqual(all,randomizeConfiguration(randomizeConfiguration(randomizeConfiguration(d,'material',seed),'finish',seed),'lighting',seed));assert.deepEqual(all.sculpture.generator,d.sculpture.generator);assert.deepEqual(all,randomizeConfiguration(d,'appearance',seed));assert.deepEqual(parseConfiguration(serializeConfiguration(all)),all);}
for(const scope of ['material','finish','lighting']){const promoted=randomizeConfiguration(base,scope,42);assert.equal(promoted.schemaVersion,'1.2.0');assert.deepEqual(promoted.sculpture.generator,base.sculpture.generator);assert.deepEqual(base,createDefaultConfiguration());}
assert.equal(selectGeometry(d,'cube').schemaVersion,'1.2.0');
const state=createEditorState(base);state.begin('Appearance gesture');state.replace(d);state.replace(selectFinish(d,'hammered'));state.commit();assert.equal(state.history.undo,1);state.undo();assert.deepEqual(state.document,base);state.redo();state.begin('Cancelled');state.replace(selectMaterial(d,'glass'));state.cancel();assert.equal(state.document.sculpture.finish.type,'hammered');state.dispose();
const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},store=createLocalStore(storage);store.load();assert(store.save(d,[{id:'one',name:'Old',document:base},{id:'two',name:'M4',document:d}]).ok);assert.deepEqual(createLocalStore(storage).load().value.document,d);
for(const version of ['1.3.0','2.0.0']){const bad=cloneConfiguration(d);bad.schemaVersion=version;assert.throws(()=>cloneConfiguration(bad));}
assert.equal(appearanceCapabilities(d).gltf.meshMaterialSupported,true);assert.equal(appearanceCapabilities(promoteAppearance(base)).gltf.meshMaterialSupported,false);
assert.deepEqual(JSON.parse(fs.readFileSync(new URL('../demo/appearances.json',import.meta.url))),appearanceExamples());
for(const v of Object.values(appearanceExamples()))cloneConfiguration(v);
console.log(`PASS: ${cases} material/finish/family/boundary cases; all presets and profiles, optical/finish independence, mode restoration without geometry rebuild, map hashes/normals/colour space, compatibility, random streams, history and storage.`);
