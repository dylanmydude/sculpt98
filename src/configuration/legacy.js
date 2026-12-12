import {DEFAULTS,CONTROL_GROUPS,SHAPE_PRESETS,MATERIAL_PRESETS} from '../settings.js';
import {VARIATIONS} from '../variations.js';
import {cloneConfiguration,validateConfiguration} from './schema.js';
import {SCHEMA_VERSION,RUNTIME_VERSION} from './definition.js';

export function poseQuaternion([x,y,z]){
  const c1=Math.cos(x/2),c2=Math.cos(y/2),c3=Math.cos(z/2),s1=Math.sin(x/2),s2=Math.sin(y/2),s3=Math.sin(z/2);
  return [s1*c2*c3+c1*s2*s3,c1*s2*c3-s1*c2*s3,c1*c2*s3+s1*s2*c3,c1*c2*c3-s1*s2*s3];
}
const pick=(source,group)=>Object.fromEntries(CONTROL_GROUPS[group].map(([key])=>[key,source[key]]));
export function createDefaultConfiguration(variation='aperture'){
  if(!Object.hasOwn(VARIATIONS,variation))throw new Error('Unknown ribbon variation');
  const spec=VARIATIONS[variation],flat={...DEFAULTS,width:spec.width,twist:spec.twist};
  return {
    format:'ribbon-sculpture',schemaVersion:SCHEMA_VERSION,runtimeVersion:RUNTIME_VERSION,engine:{name:'three',version:'0.187.0'},
    metadata:{name:spec.name,description:spec.note},random:{algorithm:'mulberry32-v1',seed:1},
    sculpture:{
      generator:{type:'ribbon',version:1,params:{variation,...pick(flat,'shape')},resolution:{segments:384,crossCount:40}},modifiers:[],
      material:{type:'legacy-film',version:1,params:{...pick(flat,'film'),baseTint:flat.baseTint}},
      finish:{type:'polished',version:1,params:{roughnessAdjustment:0}},
      transform:{position:[0,0,0],quaternion:poseQuaternion(spec.pose),scale:[1,1,1]},
    },
    lighting:{type:'legacy-studio',version:1,params:{rim:flat.rim,environment:flat.environment,environmentRotation:flat.environmentRotation}},
    background:{type:'solid',color:'#070810'},
    camera:{projection:'perspective',framing:'fit',position:[0,0,8.8],target:[0,0,0],up:[0,1,0],near:.1,far:100,fov:36},
    render:{mode:'lit',toneMapping:'agx',exposure:1,outputColorSpace:'srgb',bloom:{enabled:true,strength:flat.bloom,threshold:flat.bloomThreshold,radius:.55},quality:{antialias:true,samples:4,maxDpr:1.5,maxPixels:1400000}},
    interaction:{motion:true,speed:flat.speed,turntable:false},animation:{duration:10,loop:true,rate:1,autoplay:false,tracks:[]},assets:[],
  };
}
export function legacySettings(document){
  return {...DEFAULTS,...document.sculpture.generator.params,...document.sculpture.material.params,...document.lighting.params,bloom:document.render.bloom.strength,bloomThreshold:document.render.bloom.threshold,speed:document.interaction.speed};
}
// Mutates a caller-owned draft, never the live editor document.
export function patchLegacySettings(draft,patch){
  for(const [key,value] of Object.entries(patch)){
    if(Object.hasOwn(draft.sculpture.generator.params,key)&&key!=='variation')draft.sculpture.generator.params[key]=value;
    else if(Object.hasOwn(draft.sculpture.material.params,key))draft.sculpture.material.params[key]=value;
    else if(Object.hasOwn(draft.lighting.params,key))draft.lighting.params[key]=value;
    else if(key==='bloom'){draft.render.bloom.strength=value;draft.render.bloom.enabled=value>.001;}
    else if(key==='bloomThreshold')draft.render.bloom.threshold=value;
    else if(key==='speed')draft.interaction.speed=value;
    else throw new Error(`Unknown legacy setting: ${key}`);
  }
  return draft;
}
export function fromLegacySettings(settings={},{variation=settings.variation??'aperture',quaternion,motion=true,turntable=false}={}){
  const d=createDefaultConfiguration(variation);const {variation:legacyVariation,...values}=settings;
  if(legacyVariation!==undefined&&legacyVariation!==variation)throw new Error('Conflicting legacy variation');
  patchLegacySettings(d,values);
  if(quaternion)d.sculpture.transform.quaternion=[...quaternion];
  Object.assign(d.interaction,{motion,turntable});return cloneConfiguration(d);
}
export function applyLegacyPreset(document,kind,name){
  const presets=kind==='shape'?SHAPE_PRESETS:kind==='material'?MATERIAL_PRESETS:null;
  if(!presets||!Object.hasOwn(presets,name))throw new Error('Unknown legacy preset');
  const draft=cloneConfiguration(document);if(kind==='material'&&draft.schemaVersion==='1.2.0'){const base=createDefaultConfiguration();draft.sculpture.material=base.sculpture.material;draft.sculpture.finish=base.sculpture.finish;draft.lighting=base.lighting;draft.background=base.background;draft.render.mode='lit';draft.render.exposure=1;}patchLegacySettings(draft,presets[name]);validateConfiguration(draft);return draft;
}
export function selectLegacyVariation(document,name){
  if(!Object.hasOwn(VARIATIONS,name))throw new Error('Unknown ribbon variation');
  const d=cloneConfiguration(document),spec=VARIATIONS[name];
  if(d.sculpture.generator.type!=='ribbon')d.sculpture.generator=createDefaultConfiguration(name).sculpture.generator;
  Object.assign(d.sculpture.generator.params,{variation:name,width:spec.width,twist:spec.twist});
  d.sculpture.transform.quaternion=poseQuaternion(spec.pose);d.metadata={name:spec.name,description:spec.note};return d;
}
