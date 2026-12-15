import {buildParts} from '../animation/morph.js';
import {preset,presets} from '../animation/author.js';
import {createDefaultConfiguration} from '../configuration/legacy.js';
import {cloneConfiguration} from '../configuration/schema.js';
import {GEOMETRIES} from '../geometry/descriptors.js';
import {validateSeed} from './seed.js';
import {recipe,samples} from './sampling.js';
import {chooseForm,chooseModifiers,orientation} from './forms.js';
import {chooseMaterial,chooseFinish,lightStudio,chooseBackground} from './look.js';

export const domains=['geometry','modifiers','material','finish','lighting','background','animation'];

// A saved track refers to a particular binding, sometimes by modifier ID and
// array position. Keep its source rather than silently retargeting the track.
export function animationBindings(d){
  const keep=new Set();
  if(d.sculpture.morph){keep.add('geometry');keep.add('modifiers');}
  for(const {target} of d.animation.tracks){
    if(target.startsWith('/sculpture/generator/'))keep.add('geometry');
    if(target.startsWith('/sculpture/modifiers/'))keep.add('modifiers');
    if(target.startsWith('/sculpture/material/'))keep.add('material');
    if(target.startsWith('/lighting/')||target==='/render/exposure')keep.add('lighting');
  }
  return keep;
}

function animate(seed,d,keep){
  const r=samples(seed,'animation'),{generator,modifiers}=d.sculpture;
  const family=generator.type;
  const dense=GEOMETRIES[family]?.capabilities.implicit||['shell','origami','inflated','rings','star','torus-knot','mobius'].includes(family);
  function room(...types){
    const extra=types.filter(type=>!modifiers.some(m=>m.enabled&&m.type===type));
    return !keep.has('modifiers')&&!dense&&modifiers.length+extra.length<=3;
  }
  const choices=Object.keys(presets).filter(id=>{
    if(id==='sheen')return !keep.has('material');
    if(id==='light')return !keep.has('lighting');
    if(id==='twist')return family==='ribbon'?!keep.has('geometry'):family!=='cube'&&room('twist');
    if(id==='bend')return !['cube','ribbon'].includes(family)&&room('bend','stretch');
    return true;
  });
  const id=r.pick('preset',choices);
  const gentle=id==='twist'||id==='bend';
  d.animation.duration=r.pick('duration',[6,8,10,12,14,16]);
  d.animation.rate=r.pick('rate',[.65,.75,.9,1,1.1]);
  d.animation.autoplay=true;
  return preset(d,id,{
    direction:r.pick('direction',[-1,1]),
    intensity:Number((gentle?r.centred('amplitude',.15,.36):r.centred('amplitude',.3,.8)).toFixed(2)),
    easing:r.pick('interpolation',['smooth','smooth','smooth','linear']),
  });
}

// Fit against the rotation origin, including asymmetric shapes, all parts and
// the outer extent of a retained morph. The renderer handles aspect changes.
function frame(seed,d){
  const parts=buildParts(d.sculpture);
  let radius2=0;
  try{
    for(const {geometry:g} of parts){
      const p=g.attributes.position.array;
      for(let i=0;i<p.length;i+=3)radius2=Math.max(radius2,p[i]**2+p[i+1]**2+p[i+2]**2);
      if(g.morphAttributes.position?.length){
        g.computeBoundingSphere();
        radius2=Math.max(radius2,(g.boundingSphere.center.length()+g.boundingSphere.radius)**2);
      }
    }
  }finally{for(const part of parts)part.geometry.dispose();}
  if(!Number.isFinite(radius2)||radius2<=0)throw new Error('Invalid shape bounds. Try unlocking geometry or modifiers.');
  const r=samples(seed,'camera');
  let scale=1,offset=0;
  for(const track of d.animation.tracks){
    if(track.target==='/sculpture/transform/position')for(const k of track.keyframes)offset=Math.max(offset,Math.hypot(...k.value));
    if(track.target==='/sculpture/transform/scale')for(const k of track.keyframes)scale=Math.max(scale,...k.value);
  }
  const fill=r.centred('fill',.74,.88),extent=Math.sqrt(radius2)*scale+offset;
  const angle=Math.asin(Math.min(.7,extent/(8.8*fill)));
  d.camera.fov=Number((angle*360/Math.PI).toFixed(3));
  d.camera.position=[r.centred('azimuth',-1.4,1.4),r.centred('height',-.9,1.35),8.8];
  d.camera.far=Math.max(100,Math.ceil(extent*12));
}

// No unlocked field is inherited from the current document. A seed with all
// locks clear therefore reconstructs from any configuration, including v1.0.
export function randomiseAll(document,seed,locks=[]){
  validateSeed(seed);
  const source=cloneConfiguration(document),from=source.sculpture;
  const keep=new Set(locks);
  for(const key of keep)if(!domains.includes(key))throw new Error('Unknown randomisation lock.');
  if(keep.has('animation'))for(const key of animationBindings(source))keep.add(key);

  let d=createDefaultConfiguration();
  d.schemaVersion=d.runtimeVersion='1.4.0';
  d.random.seed=seed;
  const s=d.sculpture;
  const transmission=keep.has('material')&&from.material.type==='glass'&&
    (from.material.params.transmission>0||keep.has('animation')&&source.animation.tracks.some(t=>t.target==='/sculpture/material/params/transmission'));
  s.generator=keep.has('geometry')?from.generator:chooseForm(seed,{
    inflate:keep.has('modifiers')&&from.modifiers.some(m=>m.enabled&&m.type==='inflate'),transmission,
  });
  const type=s.generator.type;
  s.modifiers=keep.has('modifiers')?from.modifiers:chooseModifiers(seed,s.generator);
  s.material=keep.has('material')?from.material:chooseMaterial(seed,type,keep.has('background')&&source.background.type==='transparent');
  s.finish=keep.has('finish')?from.finish:chooseFinish(seed,s.material.type);
  s.transform.quaternion=orientation(seed,s.generator);
  if(keep.has('lighting')){
    d.lighting=source.lighting;
    d.render.exposure=source.render.exposure;
    d.render.bloom=source.render.bloom;
  }else lightStudio(seed,d);
  d.background=keep.has('background')?source.background:chooseBackground(seed,s.material.type);
  if(keep.has('animation')){
    d.animation=source.animation;
    d.interaction=source.interaction;
    if(from.morph)s.morph=from.morph;
  }else d=animate(seed,d,keep);
  const label=GEOMETRIES[type]?.label??'Ribbon';
  d.metadata={name:label+' · '+seed,description:'Randomise All · '+recipe,presetSource:recipe};
  frame(seed,d);
  return cloneConfiguration(d);
}
