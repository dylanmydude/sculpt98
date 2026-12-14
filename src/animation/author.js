import {Quaternion,Euler} from 'three';
import {cloneConfiguration} from '../configuration/schema.js';
import {addModifier} from '../configuration/geometry.js';
import {targets,read,ROTATION,WEIGHT,morphConflict} from './clip.js';

export const presets={
  spin:'Continuous rotation',orbit:'Multi-axis rotation',hover:'Floating hover',
  pulse:'Breathing pulse',twist:'Oscillating twist',bend:'Bend and stretch',
  sheen:'Material & iridescence',light:'Travelling reflections'
};

export function authored(document){
  const d=cloneConfiguration(document);
  if(d.schemaVersion<'1.3.0')d.schemaVersion=d.runtimeVersion='1.3.0';
  return d;
}

export function makeTrack(d,path,interpolation,points){
  const f=targets(d).get(path);
  if(!f)throw new Error('Choose a compatible parameter.');
  let n=1;
  while(d.animation.tracks.some(t=>t.id==='track-'+n))n++;
  const track={id:'track-'+n,target:path,interpolation,keyframes:points.map(([time,value])=>({time,value}))};
  if(f.modifierId)track.modifierId=f.modifierId;
  d.animation.tracks.push(track);
  return track;
}

export function retime(d,duration){
  const old=d.animation.duration;
  for(const track of d.animation.tracks)for(const k of track.keyframes)k.time=k.time/old*duration;
  d.animation.duration=duration;
}

export function clearClip(d){
  d.animation.tracks=[];
  delete d.sculpture.morph;
}

export function preset(document,id,{intensity=1,direction=1,easing='smooth'}={}){
  if(!Object.hasOwn(presets,id)||!(intensity>0&&intensity<=1)||![1,-1].includes(direction))throw new Error('Choose a preset, direction and intensity between 1 and 100%.');
  let d=authored(document);
  clearClip(d);
  const length=d.animation.duration,amount=intensity*direction;
  const wave=(path,values)=>makeTrack(d,path,easing,values.map((v,i)=>[i/(values.length-1)*length,v]));
  const oscillate=(path,delta)=>{
    const {min,max}=targets(d).get(path),v=read(d,path),clamp=x=>Math.max(min,Math.min(max,x));
    wave(path,[v,clamp(v+delta),v,clamp(v-delta),v]);
  };
  function modifier(type,key,delta){
    let index=d.sculpture.modifiers.findIndex(m=>m.type===type&&m.enabled);
    if(index<0){
      if(d.sculpture.modifiers.length>=8)throw new Error('Make space for a '+type+' modifier first.');
      d=addModifier(d,type);index=d.sculpture.modifiers.length-1;
    }
    oscillate('/sculpture/modifiers/'+index+'/params/'+key,delta*amount);
  }
  const {position,quaternion,scale}=d.sculpture.transform;
  if(id==='spin'||id==='orbit'){
    const base=new Quaternion().fromArray(quaternion);
    const keys=Array.from({length:17},(_,i)=>{
      const a=direction*i*Math.PI/8;
      const tilt=id==='spin'?0:intensity;
      const delta=new Quaternion().setFromEuler(new Euler(tilt*.65*Math.sin(a),a,tilt*.36*Math.sin(2*a)));
      return [i/16*length,i===16?quaternion.slice():delta.multiply(base).normalize().toArray()];
    });
    makeTrack(d,ROTATION,'slerp',keys);
  }else if(id==='hover'){
    wave('/sculpture/transform/position',[0,1,0,-1,0].map(k=>position.map((x,i)=>x+(i===1?.34*k*amount:0))));
  }else if(id==='pulse'){
    wave('/sculpture/transform/scale',[0,1,0,-1,0].map(k=>scale.map(x=>x*(1+.15*k*amount))));
  }else if(id==='twist'){
    if(d.sculpture.generator.type==='ribbon')oscillate('/sculpture/generator/params/twist',.5*amount);
    else modifier('twist','angle',1.9);
  }else if(id==='bend'){
    modifier('bend','angle',.85);modifier('stretch','y',.22);
  }else if(id==='sheen'){
    const m=d.sculpture.material.params;
    oscillate('/sculpture/material/params/roughness',.42*amount);
    if(m.iridescence!==undefined)oscillate('/sculpture/material/params/iridescence',.95*amount);
  }else{
    const legacy=d.lighting.type==='legacy-studio';
    oscillate('/lighting/params/'+(legacy?'environmentRotation':'rotation'),(legacy?135:2.4)*amount);
    oscillate('/lighting/params/'+(legacy?'environment':'intensity'),.46*amount);
  }
  return cloneConfiguration(d);
}

export function vertexClip(document,generator){
  const d=authored(document),s=d.sculpture;
  const reason=morphConflict(s.generator,generator,s.modifiers);
  if(reason)throw new Error(reason);
  if(d.animation.tracks.some(t=>t.target.startsWith('/sculpture/generator/')))throw new Error('Remove shape parameter tracks before using a vertex morph.');
  if(Object.keys(s.generator.params).every(k=>generator.params[k]===s.generator.params[k]))throw new Error('Change the base shape after storing the target.');
  s.morph={weight:0,generator:structuredClone(generator)};
  d.animation.tracks=d.animation.tracks.filter(t=>t.target!==WEIGHT);
  makeTrack(d,WEIGHT,'smooth',[[0,0],[d.animation.duration/2,1],[d.animation.duration,0]]);
  return cloneConfiguration(d);
}
