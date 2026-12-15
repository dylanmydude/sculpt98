import assert from 'node:assert/strict';
import {Quaternion} from 'three';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {parseConfiguration,serializeConfiguration} from '../src/configuration/schema.js';
import {selectGeometry,addModifier} from '../src/configuration/geometry.js';
import {selectMaterial} from '../src/configuration/appearance.js';
import {GEOMETRIES,MODIFIERS,openSurface,inflationConflict} from '../src/geometry/descriptors.js';
import {MATERIALS,FINISHES,ENVIRONMENTS} from '../src/appearance/descriptors.js';
import {createSculpture} from '../src/runtime/sculpture.js';
import {presets,preset,vertexClip} from '../src/animation/author.js';
import {ROTATION,seamless,targets} from '../src/animation/clip.js';
import {animationBindings,domains,randomiseAll} from '../src/random/studio.js';
import {fnv1a,randomizeConfiguration} from '../src/random/seed.js';

const base=createDefaultConfiguration(),initial=serializeConfiguration(base);
const stats={families:{},materials:{},modifiers:{},finishes:{},lights:{},backgrounds:{},animations:{}};
const count=(key,value)=>stats[key][value]=(stats[key][value]??0)+1;
const stackOrders=new Set();
let maxFill=0,maxVertices=0,maxTriangles=0;
function animationType({tracks}){
  const [{target,keyframes}]=tracks;
  if(target===ROTATION){
    const delta=new Quaternion().fromArray(keyframes[4].value)
      .multiply(new Quaternion().fromArray(keyframes[0].value).invert());
    return Math.abs(delta.x)+Math.abs(delta.z)>1e-5?'orbit':'spin';
  }
  if(target.endsWith('/position'))return 'hover';
  if(target.endsWith('/scale'))return 'pulse';
  if(target.startsWith('/lighting/'))return 'light';
  if(target.startsWith('/sculpture/material/'))return 'sheen';
  return tracks.length===2?'bend':'twist';
}

function checkMesh(g){
  const {position,normal,uv}=g.attributes,p=position.array,n=normal.array,index=g.index?.array;
  assert(position.count>0&&position.count===normal.count&&position.count===uv.count);
  let radius2=0;
  for(let i=0;i<p.length;i+=3){
    const l=n[i]**2+n[i+1]**2+n[i+2]**2;
    assert(l>.9&&l<1.1,'Invalid normal');
    radius2=Math.max(radius2,p[i]**2+p[i+1]**2+p[i+2]**2);
  }
  assert(Number.isFinite(radius2)&&radius2>0&&uv.array.every(Number.isFinite));
  for(let i=0;i<(index?.length??position.count);i+=3){
    const a=(index?index[i]:i)*3,b=(index?index[i+1]:i+1)*3,c=(index?index[i+2]:i+2)*3;
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    assert((y*w-z*v)**2+(z*u-x*w)**2+(x*v-y*u)**2>0,'Invalid triangle');
  }
  return radius2;
}

function reconstruct(d){
  const runtime=createSculpture(d);
  try{
    const {vertices,triangles}=runtime.diagnostics;
    maxVertices=Math.max(maxVertices,vertices);maxTriangles=Math.max(maxTriangles,triangles);
    const sine=Math.sin(d.camera.fov*Math.PI/360),distance=Math.max(8.8,runtime.bounds.radius*1.06/sine);
    const deform=d.animation.tracks.some(t=>/\/sculpture\/(generator|modifiers)\//.test(t.target));
    let radius2=0;
    for(const phase of [0,.25,.5,.75,1]){
      assert(runtime.evaluate(phase*d.animation.duration).every(Number.isFinite));
      const mesh=runtime.object;
      if(!phase||deform){
        radius2=0;
        mesh.traverse(o=>{radius2=Math.max(radius2,checkMesh(o.geometry));});
      }
      const extent=Math.sqrt(radius2)*Math.max(...mesh.scale.toArray())+mesh.position.length();
      const fill=extent/(distance*sine);
      assert(fill>0&&fill<1&&distance+extent<d.camera.far&&distance-extent>d.camera.near,'Clipped frame '+phase);
      maxFill=Math.max(maxFill,fill);
    }
  }finally{runtime.dispose();}
  assert(runtime.diagnostics.disposed);
}

let previous=base;
for(let seed=0;seed<1024;seed++){
  try{
    const d=randomiseAll(base,seed),text=serializeConfiguration(d),copy=parseConfiguration(text);
    assert.equal(serializeConfiguration(randomiseAll(previous,seed)),text);
    assert.deepEqual(copy,d);assert.equal(d.random.seed,seed);
    assert.equal(d.metadata.presetSource,'studio-v1');
    const {generator:g,material:m,modifiers:stack,finish}=d.sculpture;
    count('families',g.type);count('materials',m.type);count('finishes',finish.type);
    count('lights',d.lighting.type);count('backgrounds',d.background.type);count('animations',animationType(d.animation));
    assert(stack.length<=3&&new Set(stack.map(mod=>mod.type)).size===stack.length);
    for(const mod of stack)count('modifiers',mod.type);
    stackOrders.add(stack.map(mod=>mod.type).join('/'));
    if(inflationConflict(g.type))assert(!stack.some(mod=>mod.type==='inflate'));
    if(m.type==='glass')assert(!openSurface(g.type)&&d.background.type!=='transparent');
    const bindings=targets(d);
    assert(d.animation.tracks.length&&seamless(d.animation)&&d.animation.tracks.every(t=>bindings.has(t.target)));
    if(seed>=247&&seed<=282){
      for(const scope of ['geometry','modifiers','material','finish','lighting','appearance','complete']){
        const scoped=randomizeConfiguration(d,scope,seed+13);
        assert.equal(scoped.sculpture.generator.type,g.type);
        assert.deepEqual(scoped.animation,d.animation);
      }
    }
    reconstruct(copy);previous=d;
  }catch(error){throw new Error('Invalid recipe for seed '+seed,{cause:error});}
}
for(const [group,keys] of Object.entries({
  families:['ribbon',...Object.keys(GEOMETRIES)],materials:Object.keys(MATERIALS),modifiers:Object.keys(MODIFIERS),
  finishes:Object.keys(FINISHES),lights:['legacy-studio',...Object.keys(ENVIRONMENTS)],
  backgrounds:['solid','gradient','environment','transparent'],animations:Object.keys(presets)
}))assert.deepEqual(Object.keys(stats[group]).sort(),keys.sort());
assert(stackOrders.has('twist/bend')&&stackOrders.has('bend/twist'));
assert.equal(serializeConfiguration(base),initial);
for(const [seed,hash] of [[0,195401106],[1,2340754542],[265,3748796515],[4294967295,2258821307]]){
  assert.equal(fnv1a(serializeConfiguration(randomiseAll(base,seed))),hash);
}
for(const seed of [-1,2**32,NaN,.1,'1'])assert.throws(()=>randomiseAll(base,seed),/Seed/);
assert.throws(()=>randomiseAll(base,1,['invalid']),/lock/);

const sphere=selectGeometry(base,'sphere');
const source=preset(addModifier(selectMaterial(sphere,'glass'),'inflate'),'bend');
const lookup=d=>({
  geometry:d.sculpture.generator,modifiers:d.sculpture.modifiers,material:d.sculpture.material,finish:d.sculpture.finish,
  lighting:[d.lighting,d.render.exposure,d.render.bloom],background:d.background,
  animation:[d.animation,d.interaction,d.sculpture.morph]
});
function checkLocks(input,seed,locks){
  const before=serializeConfiguration(input),next=randomiseAll(input,seed,locks);
  const expected=lookup(input),actual=lookup(next);
  const retained=locks.includes('animation')?[...locks,...animationBindings(input)]:locks;
  for(const name of retained)assert.deepEqual(actual[name],expected[name],name);
  assert.equal(serializeConfiguration(input),before);
  assert.deepEqual(randomiseAll(next,seed,locks),next);
  return next;
}
for(let mask=0;mask<128;mask++)checkLocks(source,mask,domains.filter((_,i)=>mask&(1<<i)));
checkLocks(base,0xffffffff,domains);
for(const [id,key] of [['sheen','material'],['light','lighting'],['twist','geometry'],['bend','modifiers']]){
  const clip=preset(base,id);
  assert(animationBindings(clip).has(key));
  checkLocks(clip,72,['animation']);
}
const target=structuredClone(sphere.sculpture.generator);target.params.radius=2;
const morph=vertexClip(sphere,target);
assert.deepEqual([...animationBindings(morph)],['geometry','modifiers']);
checkLocks(morph,32,['animation']);
console.log(JSON.stringify({...stats,stacks:stackOrders.size,maxVertices,maxTriangles,maxFill}));
console.log('PASS: 1024 global seeds, replay and JSON round-trip, finite geometry and framing at five clip phases, 128 lock combinations, legacy and morph bindings.');
