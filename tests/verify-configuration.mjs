import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Quaternion,Euler} from 'three';
import {createDefaultConfiguration,fromLegacySettings,legacySettings,patchLegacySettings,applyLegacyPreset,selectLegacyVariation,poseQuaternion} from '../src/configuration/legacy.js';
import {validateConfiguration,parseConfiguration,serializeConfiguration,cloneConfiguration,migrateConfiguration,ConfigurationError} from '../src/configuration/schema.js';
import {createEditorState} from '../src/editor/state.js';
import {CONTROL_GROUPS,DEFAULTS,SHAPE_PRESETS,MATERIAL_PRESETS} from '../src/settings.js';
import {VARIATIONS} from '../src/variations.js';
const baseline=JSON.parse(fs.readFileSync(new URL('./fixtures/legacy-baseline.json',import.meta.url)));
assert.deepEqual(CONTROL_GROUPS,baseline.controls,'all legacy control ranges/steps/defaults remain exact');
let cases=0;
for(const variation of Object.keys(VARIATIONS))for(const shape of Object.keys(SHAPE_PRESETS))for(const material of Object.keys(MATERIAL_PRESETS)){
  let d=applyLegacyPreset(applyLegacyPreset(createDefaultConfiguration(variation),'shape',shape),'material',material);
  assert.deepEqual(parseConfiguration(serializeConfiguration(d)),d);
  assert.deepEqual(legacySettings(d),{variation,...DEFAULTS,width:VARIATIONS[variation].width,twist:VARIATIONS[variation].twist,...SHAPE_PRESETS[shape],...MATERIAL_PRESETS[material]});
  const next=selectLegacyVariation(d,variation==='orbit'?'petal':'orbit');
  assert.deepEqual(next.sculpture.material,d.sculpture.material);assert.equal(next.sculpture.generator.params.pinch,d.sculpture.generator.params.pinch);
  cases++;
}
for(const spec of Object.values(VARIATIONS))assert.deepEqual(poseQuaternion(spec.pose),new Quaternion().setFromEuler(new Euler(...spec.pose)).toArray());
const d=createDefaultConfiguration();assert.deepEqual(legacySettings(fromLegacySettings(DEFAULTS)),{variation:'aperture',...DEFAULTS});
assert.deepEqual(migrateConfiguration(d),d);assert.notEqual(cloneConfiguration(d).sculpture,d.sculpture);
const reversed=Object.fromEntries(Object.entries(d).reverse());assert.equal(serializeConfiguration(d),serializeConfiguration(reversed));
let rejected=0;
function reject(edit,path){const value=cloneConfiguration(d);edit(value);assert.throws(()=>validateConfiguration(value),error=>error instanceof ConfigurationError&&error.issues.some(issue=>issue.path.startsWith(path)),path);rejected++;}
reject(x=>x.schemaVersion='2.0.0','/schemaVersion');reject(x=>x.runtimeVersion='2.0.0','/runtimeVersion');reject(x=>x.engine.version='0.188.0','/engine');
reject(x=>delete x.camera,'/camera');reject(x=>x.typo=true,'/typo');reject(x=>x.sculpture.generator.params.extra=1,'/sculpture/generator/params/extra');
reject(x=>x.sculpture.generator.type='gyroid','/sculpture/generator/type');reject(x=>x.sculpture.generator.version=2,'/sculpture/generator/version');reject(x=>x.sculpture.generator.resolution.segments=1e9,'/sculpture/generator/resolution');
reject(x=>x.sculpture.modifiers.push({id:'twist'}),'/sculpture/modifiers');reject(x=>x.animation.tracks.push({id:'track'}),'/animation/tracks');reject(x=>x.animation.autoplay=true,'/animation/autoplay');
reject(x=>x.assets.push({path:'../../secret'}),'/assets');reject(x=>x.render.mode='clay','/render/mode');reject(x=>x.background.type='transparent','/background/type');
reject(x=>x.sculpture.material.params.filmMin=1000,'/sculpture/material/params/filmMin');reject(x=>x.sculpture.transform.quaternion=[1,1,1,1],'/sculpture/transform/quaternion');
reject(x=>x.sculpture.transform.scale[0]=0,'/sculpture/transform/scale');reject(x=>x.camera.near=x.camera.far,'/camera/near');reject(x=>x.camera.position=[0,0,0],'/camera');reject(x=>x.camera.up=[0,0,1],'/camera');
reject(x=>x.random.seed=-1,'/random/seed');reject(x=>x.random.seed=1.5,'/random/seed');reject(x=>x.sculpture.material.params.baseTint='red','/sculpture/material/params/baseTint');
reject(x=>x.metadata.name='x'.repeat(201),'/metadata/name');reject(x=>x.render.quality.maxPixels=1e9,'/render/quality/maxPixels');
for(const group of Object.values(CONTROL_GROUPS))for(const [key,,min,max]of group){
  for(const value of [min,max]){const candidate=cloneConfiguration(d);patchLegacySettings(candidate,{[key]:value});if(key==='filmMin')patchLegacySettings(candidate,{filmMax:value});if(key==='filmMax')patchLegacySettings(candidate,{filmMin:value});validateConfiguration(candidate);}
  for(const value of [min-1,max+1,NaN,Infinity]){const candidate=cloneConfiguration(d);patchLegacySettings(candidate,{[key]:value});assert.throws(()=>validateConfiguration(candidate),ConfigurationError);rejected++;}
}
for(const bad of [null,[],new Date(),{...d,metadata:undefined}]){assert.throws(()=>validateConfiguration(bad),ConfigurationError);rejected++;}
const hidden=cloneConfiguration(d);Object.defineProperty(hidden,'hidden',{value:1});assert.throws(()=>validateConfiguration(hidden),ConfigurationError);
const sparse=cloneConfiguration(d);delete sparse.camera.position[0];sparse.camera.position.extra=0;assert.throws(()=>validateConfiguration(sparse),ConfigurationError);
assert.deepEqual(legacySettings(fromLegacySettings(legacySettings(d))),legacySettings(d));
for(const variation of ['aperture','petal','orbit'])assert.deepEqual(fromLegacySettings(undefined,{variation}),createDefaultConfiguration(variation));
const cyclic={};cyclic.self=cyclic;assert.throws(()=>validateConfiguration(cyclic),ConfigurationError);
const getter={};Object.defineProperty(getter,'secret',{enumerable:true,get(){throw new Error('Getter was executed');}});assert.throws(()=>validateConfiguration(getter),ConfigurationError);
assert.throws(()=>parseConfiguration('{"__proto__":{"polluted":true}}'),ConfigurationError);assert.equal({}.polluted,undefined);
assert.throws(()=>parseConfiguration('{bad'),ConfigurationError);assert.throws(()=>parseConfiguration(' '.repeat(1024*1024+1)),ConfigurationError);
let deep={};for(let i=0;i<34;i++)deep={next:deep};assert.throws(()=>validateConfiguration(deep),ConfigurationError);
for(const seed of [0,4294967295]){const candidate=cloneConfiguration(d);candidate.random.seed=seed;validateConfiguration(candidate);}
const store=createEditorState(d);let notifications=0;const off=store.subscribe(()=>notifications++);
assert.throws(()=>store.edit(x=>{x.camera.near=-1;}),ConfigurationError);assert.equal(store.revision,0);assert.equal(notifications,0);assert.deepEqual(store.document,d);
assert.throws(()=>{store.document.sculpture.generator.params.width=1;},TypeError);
store.edit(x=>patchLegacySettings(x,{width:.9}));assert.equal(store.document.sculpture.generator.params.width,.9);assert.equal(d.sculpture.generator.params.width,.78);assert.equal(notifications,1);
off();store.replace(d);assert.equal(notifications,1);store.dispose();store.dispose();assert.throws(()=>store.replace(d));
console.log(`PASS: ${cases} preset configuration round trips; all 25 boundaries and ${rejected}+ invalid cases; immutable/atomic editor state, canonical serialization and explicit compatibility.`);
