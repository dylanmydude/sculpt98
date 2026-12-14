import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {addModifier,selectGeometry} from '../src/configuration/geometry.js';
import {selectEnvironment,selectMaterial,selectBackground} from '../src/configuration/appearance.js';
import {parseConfiguration,serializeConfiguration,cloneConfiguration} from '../src/configuration/schema.js';
import {createEditorState} from '../src/editor/state.js';
import {createLocalStore} from '../src/editor/storage.js';
import {createSculpture} from '../src/runtime/sculpture.js';
import {preset,vertexClip,makeTrack,retime} from '../src/animation/author.js';
import {createClock,evaluate,sample,seamless,targets,ROTATION} from '../src/animation/clip.js';
import {verifyPair} from '../src/animation/morph.js';
import {generateGeometry} from '../src/geometry/generate.js';
import {createExportSnapshot,inspectExport} from '../src/exports/job.js';
import {study,studies} from '../demo/clips.js';

const legacy=createDefaultConfiguration(),sphere=selectGeometry(legacy,'sphere');
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);
for(const old of [legacy,sphere,selectMaterial(sphere,'gold')]){
  const before=serializeConfiguration(old),next=preset(old,'orbit');
  assert.equal(next.schemaVersion,'1.3.0');assert.equal(serializeConfiguration(old),before);
  assert.deepEqual(parseConfiguration(serializeConfiguration(next)),next);
  assert.equal(selectBackground(next,'transparent').schemaVersion,'1.3.0');
}
const movement=study('orbit');
for(const edit of [
  d=>d.animation.tracks.push(structuredClone(d.animation.tracks[0])),
  d=>d.animation.tracks[0].target='/__proto__/x',
  d=>d.animation.tracks[0].target='/sculpture/generator/params/p',
  d=>d.animation.tracks[0].interpolation='linear',
  d=>d.animation.tracks[0].keyframes[1].time=0,
  d=>d.animation.tracks[0].keyframes[1].value=[0,0,0,0],
  d=>d.animation.duration=1,d=>d.animation.rate=0,d=>d.animation.rate=Infinity,
  d=>d.animation.tracks[0].keyframes[1].value=1,
  d=>d.animation.tracks[0].keyframes[0].time=-1
]){
  const copy=cloneConfiguration(movement);edit(copy);assert.throws(()=>cloneConfiguration(copy));
}
for(const t of [-1,Infinity,NaN])assert.throws(()=>evaluate(movement,t));
const curve={keyframes:[{time:0,value:0},{time:2,value:8}]};
for(const [interpolation,value] of [['smooth',1.25],['linear',2],['step',0]]){
  const track={...curve,interpolation};near(sample(track,.5),value);near(sample(track,2),8);
}
const short={interpolation:'slerp',keyframes:[{time:0,value:[0,0,0,1]},{time:1,value:[0,0,0,-1]}]};
near(Math.abs(sample(short,.5)[3]),1);
for(const item of studies){
  const d=study(item.id),duration=d.animation.duration;
  assert(seamless(d.animation),item.id);
  const ordered=Array.from({length:101},(_,i)=>evaluate(d,duration*i/100));
  for(let i=100;i>=0;i--){
    const result=evaluate(d,duration*i/100);
    assert.deepEqual(result,ordered[i]);cloneConfiguration(result);
    near(new Quaternion().fromArray(result.sculpture.transform.quaternion).length(),1);
  }
  assert.deepEqual(evaluate(d,duration*1.5),evaluate(d,duration*.5));
  const s=createSculpture(d),probe=t=>{
    s.evaluate(t);
    return [s.object.quaternion.toArray(),s.object.position.toArray(),s.object.scale.toArray(),
      s.object.getVertexPosition(24,new Vector3()).toArray(),s.baseMaterial.roughness,s.sampledLighting];
  };
  const expected=probe(duration*.35);
  probe(duration);probe(duration*.8);probe(0);assert.deepEqual(probe(duration*.35),expected);
  s.dispose();assert.throws(()=>s.evaluate(1));
}
// A base edit can match the sampled parameters but change the deformation bounds.
{
  const clip=preset(addModifier(sphere,'twist'),'hover');
  clip.sculpture.modifiers[0].params.angle=2;
  makeTrack(clip,'/sculpture/generator/params/radius','linear',[[0,1.6],[5,2.4],[10,1.6]]);
  const live=createSculpture(clip);
  live.evaluate(5);
  clip.sculpture.generator.params.radius=2.4;
  const fresh=createSculpture(clip);
  assert(live.update(clip).geometry,'A changed base must refresh the mesh and camera bounds');
  for(const t of [5,4,5]){
    live.evaluate(t);fresh.evaluate(t);
    for(const name of ['position','normal']){
      assert.deepEqual(live.object.geometry.attributes[name].array,fresh.object.geometry.attributes[name].array);
    }
  }
  live.dispose();fresh.dispose();
}
// Cached modifier clips must agree with the full generator, even when an
// intermediate inflation consumes rebuilt normals or a seek returns to identity.
for(const base of [legacy,selectGeometry(legacy,'rings'),selectGeometry(legacy,'cube')]){
  let d=preset(base,'bend');
  if(base!==legacy){
    d=addModifier(d,'inflate');d.sculpture.modifiers.at(-1).params.distance=.025;
    d=addModifier(d,'twist');d.sculpture.modifiers.at(-1).params.angle=.6;
  }
  const s=createSculpture(d);
  for(const time of [4,1.1,0,8,4]){
    const config=evaluate(d,time).sculpture,reference=generateGeometry(config.generator,config.modifiers);
    s.evaluate(time);
    for(const [i,{geometry}] of reference.entries()){
      const mesh=i?s.object.children[i-1]:s.object;
      for(const name of ['position','normal'])assert(mesh.geometry.attributes[name].array.every((x,j)=>x===geometry.attributes[name].array[j]),'cached '+name);
      geometry.dispose();
    }
  }
  assert.equal(s.diagnostics.geometryBuilds,1);s.dispose();
}
const k=study('parameter');
k.animation.tracks[1].keyframes[0].value=999;assert.throws(()=>cloneConfiguration(k));
const bend=study('bend');bend.sculpture.modifiers.reverse();assert.throws(()=>cloneConfiguration(bend));
const driver=createClock();driver.configure({...movement.animation,duration:4,rate:2});
driver.tick(0);near(driver.tick(.5),1);driver.pause();near(driver.tick(10),1);
driver.seek(3);driver.play();driver.tick(0);near(driver.tick(.5),0);
driver.restart();near(driver.tick(1),0);near(driver.tick(1),2);driver.suspend();near(driver.tick(50),2);
driver.configure({...movement.animation,loop:false,rate:1});driver.tick(0);near(driver.tick(30),9);assert(!driver.playing);
driver.configure(movement.animation,true,false);assert(!driver.playing);
const state=createEditorState(legacy);
state.replace(movement,'Motion');driver.seek(1);driver.seek(0);assert.equal(state.history.undo,1);
state.edit(d=>retime(d,18));near(state.document.animation.tracks[0].keyframes.at(-1).time,18);
state.undo();assert.deepEqual(state.document,movement);state.undo();assert.deepEqual(state.document,legacy);state.redo();
const data=new Map(),storage={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k)};
const store=createLocalStore(storage,{id:()=>'animation'});
assert(store.save(movement,[{id:'test',name:'Clip',document:movement}]).ok);
assert.deepEqual(store.load().value.presets[0].document,movement);
for(const id of ['sphere','rings','torus']){
  const d=selectGeometry(legacy,id),g=structuredClone(d.sculpture.generator);
  g.params.radius+=.2;
  const clip=vertexClip(d,g),s=createSculpture(clip),object=s.object;
  s.evaluate(2.5);near(object.morphTargetInfluences[0],.5);
  const pos=object.geometry.attributes.position,target=object.geometry.morphAttributes.position[0];
  for(let i=0;i<pos.count;i++)near(object.getVertexPosition(i,new Vector3()).x,(pos.getX(i)+target.getX(i))/2);
  s.evaluate(5);s.evaluate(0);assert.equal(s.diagnostics.geometryBuilds,1);
  let freed=0;object.traverse(o=>o.geometry.addEventListener('dispose',()=>freed++));s.dispose();s.dispose();assert.equal(freed,id==='rings'?3:1);
  g.resolution.segments++;assert.throws(()=>vertexClip(d,g));
}
// Fixed-grid correspondence at both resolution limits and extreme section profiles.
for(const [id,params,from,to,resolutions] of [
  ['sphere',{}, {radius:.4,x:.5,y:2,z:.5},{radius:2.5,x:2,y:.5,z:2},[{segments:16,rings:8},{segments:96,rings:64}]],
  ...[.6,2].map(profile=>['torus',{profile},{radius:.8,tube:.6},{radius:2,tube:.1},[{segments:32,section:8},{segments:192,section:40}]]),
  ['rings',{count:5,angle:.9},{radius:.6,tube:.07,spacing:.85},{radius:1.3,tube:.18,spacing:1.3},[{segments:32,section:8},{segments:192,section:40}]]
]){
  for(const resolution of resolutions){
    const d=selectGeometry(legacy,id),base=d.sculpture.generator;
    Object.assign(base.params,params,from);base.resolution=resolution;
    const target=structuredClone(base);Object.assign(target.params,to);
    const sculpture=createSculpture(vertexClip(d,target));sculpture.evaluate(2.5);sculpture.dispose();
  }
}
const end=structuredClone(sphere.sculpture.generator);end.params.y=1.3;
assert.throws(()=>vertexClip(legacy,end));assert.throws(()=>vertexClip(addModifier(sphere,'bend'),end));
assert.throws(()=>vertexClip(movement,movement.sculpture.generator));
const rings=selectGeometry(legacy,'rings'),wrong=structuredClone(rings.sculpture.generator);wrong.params.count++;
assert.throws(()=>vertexClip(rings,wrong));
for(const corrupt of [
  p=>p.id='other',p=>p.geometry.index.array.reverse(),
  p=>p.geometry.attributes.uv.array.reverse(),p=>p.geometry.attributes.position.setX(0,50),
  p=>p.geometry.attributes.position.array.fill(0),
  // Endpoint preserves winding, but contracts to one point at the halfway weight.
  p=>p.geometry.attributes.position.array.forEach((v,i,a)=>a[i]=-v)
]){
  const a=generateGeometry(end)[0],b=generateGeometry(end)[0];corrupt(b);
  assert.throws(()=>verifyPair(a,b,end));a.geometry.dispose();b.geometry.dispose();
}
const mixed=study('vertex');makeTrack(mixed,'/render/exposure','step',[[0,1],[2,2]]);
const report=inspectExport(createExportSnapshot(mixed,{target:'glb'}));
assert(!report.allowed&&report.losses.some(x=>x.path==='/render/exposure'));
assert.equal(inspectExport(createExportSnapshot(mixed,{target:'glb',includeAnimation:false})).losses.filter(e=>e.id.startsWith('track-')).length,2);
assert(!createExportSnapshot(mixed,{automatic:false}).configuration.animation.autoplay);
const collapsed=study('hover');
collapsed.animation.tracks[0].keyframes[2].time=collapsed.animation.tracks[0].keyframes[1].time+1e-9;
assert(inspectExport(createExportSnapshot(collapsed,{target:'glb'})).losses.some(e=>e.message.includes('float32')));
assert(!targets(movement).has('/sculpture/generator/params/p'));
assert(targets(movement).has(ROTATION));
console.log('PASS: ten animation studies, 1010 ordered/reverse samples, typed key bounds, clocks, storage/history, morph correspondence, continuous area rejection, disposal and export policies.');
