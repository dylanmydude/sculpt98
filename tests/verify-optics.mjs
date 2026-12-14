import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DoubleSide,FrontSide,ShaderLib,SRGBColorSpace,NoColorSpace} from 'three';
import {MATERIALS,FINISHES} from '../src/appearance/descriptors.js';
import {appearanceCapabilities} from '../src/appearance/capabilities.js';
import {createAppearance} from '../src/appearance/materials.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {parseConfiguration,serializeConfiguration} from '../src/configuration/schema.js';
import {selectGeometry} from '../src/configuration/geometry.js';
import {selectFinish,selectMaterial,selectMode} from '../src/configuration/appearance.js';
import {targets,evaluate} from '../src/animation/clip.js';
import {makeTrack} from '../src/animation/author.js';
import {randomizeConfiguration} from '../src/random/seed.js';

const initial=createDefaultConfiguration(),prefix='/sculpture/material/params/';
const digest=t=>createHash('sha256').update(t.image.data).digest('hex');
const roundTrip=d=>parseConfiguration(serializeConfiguration(d));
const copper=selectMaterial(initial,'copper'),holographic=selectMaterial(initial,'holographic');
const disposed=new Map();
function watch(resource){
 disposed.set(resource,0);
 resource.addEventListener('dispose',()=>disposed.set(resource,disposed.get(resource)+1));
}
let combinations=0;
for(const d of [copper,holographic]){
 const {type}=d.sculpture.material,isCopper=type==='copper';
 const cap=appearanceCapabilities(d);
 assert.equal(cap.gltf.meshMaterialSupported,isCopper);
 assert.equal(cap.material.portable,isCopper);
 if(!isCopper)assert.match(cap.gltf.reasons.join(' '),/diffraction/);
 const desc=MATERIALS[type],allowed=targets(d);
 for(const [key,field] of Object.entries(desc.params)){
  assert.equal(allowed.has(prefix+key),field.type==='number'&&field.animatable,key);
 }
 const ids=new Set();
 for(let i=0;i<desc.presets.length;i++){
  const p=selectMaterial(initial,type,i);
  ids.add(JSON.stringify(p.sculpture.material.params));
  assert.deepEqual(roundTrip(p),p);
  const app=createAppearance(p),base=app.base;
  if(isCopper){
   let patina=0;
   const bytes=base.metalnessMap.image.data;
   for(let j=2;j<bytes.length;j+=4)if(bytes[j]<128)patina++;
   assert(Math.abs(patina*4/bytes.length-p.sculpture.material.params.coverage)<.025);
  }
  for(const finish of Object.keys(FINISHES)){
   const next=selectFinish(p,finish),material=app.update(next);
   assert.equal(material,base);
   assert.equal(!!material.normalMap,finish!=='polished');
   assert.equal(material.iridescence,0);
   if(isCopper){
    assert.equal(material.roughnessMap,material.metalnessMap);
    assert.equal(material.map.colorSpace,SRGBColorSpace);
    assert.equal(material.roughnessMap.colorSpace,NoColorSpace);
   }
   assert.deepEqual(next.sculpture.material,p.sculpture.material);
   const restored=createAppearance(roundTrip(next));
   for(const map of ['map','normalMap','roughnessMap','metalnessMap']){
    if(material[map])assert.equal(digest(restored.base[map]),digest(material[map]));
   }
   restored.dispose();combinations++;
  }
  app.dispose();
 }
 assert(ids.size>=3);
 for(const seed of [0,1,4294967295]){
  const sampled=randomizeConfiguration(d,'material',seed);
  assert.deepEqual(roundTrip(sampled),randomizeConfiguration(d,'material',seed));
 }
 const folded=selectGeometry(d,'origami'),session=createAppearance(folded);
 for(const mode of ['lit','wireframe','clay','normals'])assert.equal(session.update(selectMode(folded,mode)).side,DoubleSide);
 assert.equal(session.update(d).side,FrontSide);
 session.dispose();
}

const app=createAppearance(copper);
const {map,metalnessMap}=app.base;
for(const resource of [app.base,map,metalnessMap])watch(resource);
assert.equal(app.diagnostics.copperBytes,786432);
assert.equal(digest(map),'e830198fc14e97be6c73c63a6910709f161b42bd0367f05194c46ecde47adb50');
assert.equal(digest(metalnessMap),'ee8748af23dedc606d75de54bf89a27f04fb9c06e696c0cfb50dab29f439da70');
const animate=roundTrip(copper);
makeTrack(animate,prefix+'roughness','linear',[[0,.2],[1,.8]]);
makeTrack(animate,prefix+'metalness','linear',[[0,.9],[1,.1]]);
assert.throws(()=>makeTrack(animate,prefix+'coverage','linear',[[0,0],[1,1]]),/compatible/);
const animated=app.update(evaluate(roundTrip(animate),.5));
assert.equal(animated.roughness,.5);assert.equal(animated.metalness,.5);
assert.equal(app.diagnostics.copperBuilds,1);

const brushed=selectFinish(copper,'brushed');
const albedo=digest(map);
const normal=app.update(brushed).normalMap,initialRough=digest(metalnessMap);
watch(normal);
brushed.sculpture.finish.params.orientation=.76;
app.update(brushed);
assert.equal(app.base.normalMap,normal);assert.equal(normal.rotation,.76);
assert.notEqual(digest(metalnessMap),initialRough);
assert.equal(digest(map),albedo);
brushed.sculpture.finish.params.intensity=0;
app.update(brushed);
assert.equal(disposed.get(normal),1);
assert.equal(digest(metalnessMap),'ee8748af23dedc606d75de54bf89a27f04fb9c06e696c0cfb50dab29f439da70');
const changes=roundTrip(copper),p=changes.sculpture.material.params;
p.seed=4294967295;p.corrosionScale=16;
app.update(changes);assert.notEqual(digest(map),albedo);
p.variation=0;
for(const coverage of [0,1]){
 p.coverage=coverage;
 app.update(changes);
 const selected=coverage?p.patinaColor:p.color;
 assert.equal('#'+Buffer.from(map.image.data.subarray(0,3)).toString('hex'),selected);
 assert.equal(metalnessMap.image.data[2],Math.round((coverage?p.patinaMetalness:1)*255));
}
assert.equal(app.base.map,map);assert.equal(app.base.roughnessMap,metalnessMap);
assert.equal(digest(app.update(copper).map),albedo);

const holo=app.update(holographic),shader={...ShaderLib.physical,uniforms:{}};
watch(holo);
for(const resource of [map,metalnessMap])assert.equal(disposed.get(resource),1);
holo.onBeforeCompile(shader);
assert.match(shader.vertexShader,/holoPosition=transformed/);
assert.match(shader.fragmentShader,/reflect\(-holoView,normal\)/);
assert(shader.fragmentShader.indexOf('float holoFacing')>shader.fragmentShader.indexOf('#include <normal_fragment_maps>'));
assert(shader.fragmentShader.indexOf('float holoFacing')<shader.fragmentShader.indexOf('#include <lights_physical_fragment>'));
assert.throws(()=>holo.onBeforeCompile({...ShaderLib.physical,uniforms:{},fragmentShader:''}),/r187/);
const fallback=holo.clone();
assert.notEqual(holo.customProgramCacheKey(),fallback.customProgramCacheKey());
assert.equal(holo.color.getHex(),fallback.color.getHex());
fallback.dispose();
const version=holo.version,clip=roundTrip(holographic);
makeTrack(clip,prefix+'angle','linear',[[0,-1],[1,1]]);
makeTrack(clip,prefix+'intensity','linear',[[0,0],[1,1]]);
app.update(evaluate(roundTrip(clip),.5));
assert.deepEqual(shader.uniforms.holoAxis.value.toArray(),[1,0]);
assert.equal(shader.uniforms.holoIntensity.value,.5);
assert.equal(holo.version,version);
assert.equal(app.diagnostics.copperBytes,0);
app.dispose();app.dispose();
for(const count of disposed.values())assert.equal(count,1);
console.log('PASS:',combinations,'M7 material preset/finish combinations, patina map hashes and coverage, independent UV transforms, shader injection, parameters, animation, sides and disposal.');

if(process.argv.includes('--measure')){
 function bench(label,fn,batch=1){
  const samples=[];
  for(let i=0;i<35;i++){
   const t=performance.now();
   for(let j=0;j<batch;j++)fn(i*batch+j);
   if(i>=5)samples.push((performance.now()-t)/batch);
  }
  samples.sort((a,b)=>a-b);
  console.log(label,'median',samples[15].toFixed(4),'p95',samples[28].toFixed(4),'ms');
 }
 const maximum=roundTrip(copper);maximum.sculpture.material.params.corrosionScale=16;
 bench('Copper scale 4',()=>createAppearance(copper).dispose());
 bench('Copper scale 16',()=>createAppearance(maximum).dispose());
 const painted=roundTrip(copper),owner=createAppearance(painted),source=painted.sculpture.material.params;
 bench('Copper coverage',i=>{source.coverage=i/40;owner.update(painted);});
 bench('Copper roughness',i=>{source.roughness=i%100/100;owner.update(painted);},100);
 owner.dispose();
 bench('Holographic creation',()=>createAppearance(holographic).dispose(),100);
 const foil=roundTrip(holographic),surface=createAppearance(foil);
 bench('Holographic uniforms',i=>{foil.sculpture.material.params.angle=i%100/100;surface.update(foil);},100);
 surface.dispose();
}
