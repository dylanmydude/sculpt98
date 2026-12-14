import {Quaternion} from 'three';
import {GEOMETRIES,MODIFIERS,openSurface} from '../geometry/descriptors.js';
import {MATERIALS,ENVIRONMENTS} from '../appearance/descriptors.js';
import {CONTROL_GROUPS} from '../settings.js';

export const ROTATION='/sculpture/transform/quaternion', WEIGHT='/sculpture/morph/weight';
export const vertexFamilies=['sphere','torus','rings'];
export const read=(d,path)=>path.slice(1).split('/').reduce((v,k)=>v[k],d);
const legacy=group=>Object.fromEntries(CONTROL_GROUPS[group].map(([key,label,min,max])=>[key,{type:'number',label,min,max,animatable:true}]));

// The same allowlist drives import, track editing and sampling. Topology and IDs are immutable.
export function targets(d){
  const {generator:g,material:m,modifiers,morph}=d.sculpture, result=new Map();
  function add(path,label,min,max,size=1,modifierId){
    result.set(path,{path,label,min,max,size,modifierId});
  }
  function fields(path,group,descriptors,id){
    for(const [k,f] of Object.entries(descriptors)){
      if(f.type!=='number'||!f.animatable||f.topology||['filmMin','filmMax'].includes(k))continue;
      if(k==='transmission'&&openSurface(g.type))continue;
      add(path+'/'+k,group+' · '+f.label,f.min,f.max,1,id);
    }
  }
  add('/sculpture/transform/position','Position · XYZ',-1e6,1e6,3);
  add('/sculpture/transform/scale','Scale · XYZ',.000001,1000,3);
  add(ROTATION,'Rotation · XYZW',-1,1,4);
  if(morph)add(WEIGHT,'Vertex morph · Weight',0,1);
  else fields('/sculpture/generator/params','Shape',g.type==='ribbon'?legacy('shape'):GEOMETRIES[g.type].params);
  modifiers.forEach((mod,i)=>{
    if(mod.enabled)fields('/sculpture/modifiers/'+i+'/params',MODIFIERS[mod.type].label+' '+(i+1),MODIFIERS[mod.type].params,mod.id);
  });
  fields('/sculpture/material/params','Material',m.type==='legacy-film'?legacy('film'):MATERIALS[m.type].params);
  const lights=d.lighting.type==='legacy-studio'?legacy('lighting'):ENVIRONMENTS[d.lighting.type].params;
  fields('/lighting/params','Studio',Object.fromEntries(Object.keys(d.lighting.params).map(k=>[k,lights[k]])));
  add('/render/exposure','Studio · Exposure',.000001,100);
  return result;
}

export function morphConflict(a,b,modifiers=[]){
  if(a.type!==b.type||a.version!==b.version)return 'Use the same family and generator version for both shapes.';
  if(GEOMETRIES[a.type]?.capabilities.implicit)return 'Field edits can change topology. Vertex morphs require a sphere, torus or interlocking rings. Animate the transform or modifiers instead.';
  if(!vertexFamilies.includes(a.type))return 'Vertex morphs require a sphere, torus or interlocking rings. Use parameter keys for this family.';
  if(modifiers.length)return 'Remove modifiers before creating a vertex morph.';
  if(Object.keys(a.resolution).some(k=>a.resolution[k]!==b.resolution[k]))return 'Both shapes need the same resolution.';
  if(a.params.count!==b.params.count)return 'Ring part identities and count must match.';
  if(a.params.angle!==b.params.angle)return 'Both shapes must use the same alternating ring angle.';
  if(a.params.profile!==b.params.profile)return 'Use the same torus section profile.';
  return '';
}
export function validateClip(d,issues){
  const {tracks,duration}=d.animation,{generator,morph,modifiers}=d.sculpture;
  const fail=(path,message)=>issues.push({path,message});
  if(morph){
    const reason=morphConflict(generator,morph.generator,modifiers);
    if(reason)fail('/sculpture/morph',reason);
    if(!tracks.some(t=>t.target===WEIGHT))fail('/sculpture/morph','A vertex morph requires a weight track.');
  }
  const allowed=targets(d),ids=new Set(),paths=new Set();
  let total=0;
  tracks.forEach(({target,id,interpolation,keyframes,modifierId},i)=>{
    const p='/animation/tracks/'+i,f=allowed.get(target);
    if(!f||f.modifierId!==modifierId)return fail(p+'/target','Incompatible animation target '+target+'. Remove the bound track before changing its source.');
    if(ids.has(id)||paths.has(target))fail(p,'Track IDs and targets must be unique.');
    ids.add(id);paths.add(target);
    if((target===ROTATION)!==(interpolation==='slerp'))fail(p+'/interpolation','Rotations require spherical interpolation. Other tracks use linear, step or smooth.');
    total+=keyframes.length;
    keyframes.forEach(({time,value},j)=>{
      const at=p+'/keyframes/'+j;
      if(time>duration||j&&time<=keyframes[j-1].time)fail(at+'/time','Key times must increase strictly within the clip.');
      const v=Array.isArray(value)?value:[value];
      if(Array.isArray(value)!==(f.size>1)||v.length!==f.size||v.some(x=>!Number.isFinite(x)||x<f.min||x>f.max))fail(at+'/value',f.label+' requires '+f.size+' value(s) in '+f.min+' … '+f.max);
      else if(target===ROTATION&&Math.abs(Math.hypot(...v)-1)>1e-7)fail(at+'/value','Use a normalized quaternion.');
    });
  });
  if(total>2048)fail('/animation/tracks','Maximum 2048 keys per clip.');
}
export function sample(track,time){
  const {keyframes:k,interpolation:mode}=track;
  let lo=0,hi=k.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(k[mid].time<=time)lo=mid+1;else hi=mid;}
  const a=k[Math.max(0,lo-1)],b=k[lo];
  if(!lo||!b||mode==='step'||a.time===time)return Array.isArray(a.value)?a.value.slice():a.value;
  let u=(time-a.time)/(b.time-a.time);
  if(mode==='slerp')return new Quaternion().fromArray(a.value).slerp(new Quaternion().fromArray(b.value),u).normalize().toArray();
  if(mode==='smooth')u=u*u*(3-2*u);
  const mix=(x,y)=>Math.min(Math.max(x,y),Math.max(Math.min(x,y),x+(y-x)*u));
  return Array.isArray(a.value)?a.value.map((x,i)=>mix(x,b.value[i])):mix(a.value,b.value);
}
export function seamless(animation){
  return animation.tracks.every(t=>{
    const a=sample(t,0),b=sample(t,animation.duration);
    return t.target===ROTATION?Math.abs(new Quaternion().fromArray(a).dot(new Quaternion().fromArray(b)))>1-1e-7:JSON.stringify(a)===JSON.stringify(b);
  });
}
// Input is already validated. Copy only branches touched by tracks. Clip seconds include the end key.
export function evaluate(d,time){
  if(!Number.isFinite(time)||time<0)throw new RangeError('Time must be finite and nonnegative');
  const {duration,loop,tracks}=d.animation;
  if(time>duration)time=loop?time%duration:duration;
  const frame={...d};
  for(const track of tracks){
    const parts=track.target.slice(1).split('/'),key=parts.pop();
    let node=frame;
    for(const part of parts){
      const value=node[part];
      node=node[part]=Array.isArray(value)?value.slice():{...value};
    }
    node[key]=sample(track,time);
  }
  return frame;
}

// Owns no timers. The editor, native player or Fiber supplies elapsed seconds.
export function createClock(){
  let time=0,playing=false,clip,first=true;
  const api={
    get time(){return time;},get playing(){return playing;},
    configure(animation,reset=true,auto=true){
      clip=animation;
      if(reset){time=0;playing=!!(auto&&clip.autoplay&&clip.tracks.length);first=true;}
      else {time=Math.min(time,clip.duration);if(!clip.tracks.length)api.pause();}
    },
    play(){if(time>=clip.duration)time=0;playing=!!clip.tracks.length;first=true;},
    pause(){playing=false;},
    restart(){time=0;api.play();},
    seek(t){if(!Number.isFinite(t)||t<0)throw new RangeError('Invalid clip time');time=Math.min(t,clip.duration);api.pause();},
    suspend(){first=true;},
    tick(dt){
      if(!playing)return time;
      if(first){first=false;return time;}
      if(!Number.isFinite(dt)||dt<0)throw new RangeError('Invalid time interval');
      time+=dt*clip.rate;
      if(time>=clip.duration){
        if(clip.loop)time%=clip.duration;
        else {time=clip.duration;playing=false;}
      }
      return time;
    }
  };
  return api;
}
