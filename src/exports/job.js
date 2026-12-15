import {videoOptions,videoEstimate} from './video-plan.js';
import {trackLoss} from './tracks.js';
import {seamless} from '../animation/clip.js';
import {cloneConfiguration,serializeConfiguration} from '../configuration/schema.js';
import {selectBackground} from '../configuration/appearance.js';
import {appearanceCapabilities} from '../appearance/capabilities.js';
export const CODE_TARGETS=['three','react','html','single-html','component'];
export const TARGETS=[...CODE_TARGETS,'glb','gltf','png','video'];
export function abort(signal){if(signal?.aborted)throw new DOMException('Export cancelled','AbortError');}
export async function checkpoint(context={},message='Preparing export'){abort(context.signal);context.progress?.(message);await new Promise(r=>setTimeout(r,0));abort(context.signal);}
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
export function createExportSnapshot(configuration,options={}){
 let d=cloneConfiguration(configuration);
 const target=options.target??'three';if(!TARGETS.includes(target))throw new Error('Unknown export target');
 if(options.background==='transparent')d=selectBackground(d,'transparent');
 else if(options.background&&options.background!=='configured')throw new Error('Unknown export background');
 if(options.framing==='fit')d.camera.framing='fit';
 if(d.animation.tracks.length&&CODE_TARGETS.includes(target)){
   if(options.autoplay!==undefined)d.animation.autoplay=options.autoplay;
   if(options.automatic===false)d.animation.autoplay=false;
   if(options.loop!==undefined)d.animation.loop=options.loop;
 }
 if(options.automatic===false){d.interaction.turntable=false;d.interaction.motion=false;}
 const o={target,interactive:options.interactive!==false,automatic:options.automatic!==false,background:options.background??'configured',policy:options.policy??'strict',acceptedLosses:[...(options.acceptedLosses??[])],width:options.width??1024,height:options.height??1024,time:options.time??0,includeAnimation:options.includeAnimation!==false,includeRotation:!d.animation.tracks.length&&options.includeRotation===true,duration:options.duration??5};
 if(target==='video'){
   if(!d.animation.tracks.length&&options.includeRotation!==undefined){
     d.interaction.turntable=o.includeRotation;
     if(o.includeRotation)d.interaction.motion=true;
   }
   Object.assign(o,videoOptions(d,options));
 }
 if(!['strict','approximate','geometry-only'].includes(o.policy))throw new Error('Unknown fidelity policy');
 for(const key of ['width','height'])if(!Number.isInteger(o[key])||o[key]<16||o[key]>4096)throw new Error('Dimensions must be integers from 16 to 4096');
 if(!Number.isFinite(o.time)||o.time<0||o.time>3600)throw new Error('Sample time must be 0–3600 seconds');
 if(!Number.isFinite(o.duration)||o.duration<=0||o.duration>60)throw new Error('Rotation clip duration must be >0–60 seconds');
 if(d.animation.tracks.length&&o.time>d.animation.duration)throw new Error('Sample time must be within the clip.');
 return freeze({configuration:cloneConfiguration(d),options:o,runtime:'M8-v1',engine:'three@0.187.0'});
}
export function inspectExport(snapshot){
 const {configuration:d,options:o}=snapshot,mesh=['glb','gltf'].includes(o.target),entries=[];
 const add=(id,path,status,message)=>entries.push({id,path,status,message});
 add('geometry','/sculpture/generator',mesh?'bakeable':'supported',mesh?'Evaluated geometry and ordered modifiers; procedural editability is retained only in configuration.json.':'Shared procedural generators, ordered modifiers and full configuration are retained.');
 if(mesh){
  add('studio','/lighting','unsupported','Rectangular studio lights and PMREM reflections are omitted. Supply lighting/environment in the receiving viewer.');
  add('presentation','/render','unsupported','Background, bloom, AgX/exposure and interactive framing are omitted; the companion configuration records them.');
  if(d.sculpture.material.type==='holographic')add('spectral-shader','/sculpture/material','approximate','The angular spectrum, dispersion and interference pattern require the runtime shader. Only the underlying physical material and finish can transfer.');
  if(d.sculpture.material.type==='copper'&&o.policy!=='geometry-only')add('patina','/sculpture/material','bakeable','Seeded patina becomes fixed 256 px base colour and metallic-roughness textures. UV seams and resolution limit detail.');
  if(d.sculpture.material.type==='legacy-film')add('legacy-shader','/sculpture/material','approximate','Custom film grading and reflection gain are lost; standard physical fields only.');
  if(d.render.mode!=='lit')add('diagnostic','/render/mode','unsupported','Diagnostic display is omitted; the saved base material is exported.');
  if(!d.animation.tracks.length&&d.interaction.turntable&&d.interaction.motion&&!o.includeRotation)add('motion','/interaction/turntable','unsupported','Automatic movement is omitted; this is a static asset.');
  if(o.policy==='geometry-only')add('geometry-only','/sculpture/material','approximate','All optical materials and finishes are replaced by neutral grey.');
  else add('material','/sculpture/material','bakeable','PBR fields/extensions and 256px UV finish maps; dependent on receiving viewer extension support.');
  if(o.includeRotation)add('rotation','/interaction','bakeable','Existing turntable sampled at 30 Hz into a finite quaternion clip; no pointer or procedural animation.');
 }else add('runtime','/','supported','Shared runtime preserves the configured renderer, geometry and shader implementation on a compatible device.');
 const a=d.animation,animated=a.tracks.length>0;
 const warnings=appearanceCapabilities(d).warnings;
 if(animated){
   if(a.loop&&!seamless(a))warnings.push('Loop endpoints differ. Match the ends for a continuous loop.');
   if(mesh)warnings.push('Viewer controls looping and autoplay. Speed is baked into key times.');
   for(const track of a.tracks){
     const loss=mesh?trackLoss(track,a,o):'';
     add('track-'+track.id,track.target,loss?'unsupported':mesh?'bakeable':'supported',
       loss||(mesh?'Portable transform or morph weight keys.':o.target==='png'?'Sampled at '+o.time+' s.':'Shared absolute-time track.'));
   }
 }
 if(mesh&&d.sculpture.finish.type!=='polished')warnings.push('The receiving viewer generates tangent space from UVs; chart seams and normal-map response can differ between implementations.');
 const losses=entries.filter(e=>['unsupported','approximate'].includes(e.status));
 const permitted=!mesh||o.policy==='geometry-only'||(o.policy==='approximate'&&losses.every(e=>o.acceptedLosses.includes(e.id)));
 const pixels=o.width*o.height,estimatedBytes=pixels*(64+8*d.render.quality.samples)+64*1024*1024;
 const estimate={pixels,renderBytes:estimatedBytes,maxVertices:500000,maxTriangles:1000000};
 if(o.target==='video'){
   estimate.video=videoEstimate(d,o,estimatedBytes);
   warnings.push('Silent, opaque video. Lossy encoding and colour conversion can alter fine detail and gradients.');
   if(!animated)warnings.push(d.interaction.motion&&d.interaction.turntable?'Legacy turntable sampled at the configured speed.':'No authored tracks or active turntable. This will be a still video.');
   else warnings.push(estimate.video.matchingEndpoints?'Range endpoints match. The duplicate end frame is excluded.':'Range endpoints differ. Playback may jump when repeated.');
 }
 return {formatVersion:1,animation:animated?{duration:a.duration,rate:a.rate,loop:a.loop,autoplay:a.autoplay,seamless:seamless(a),sampleTime:o.time}:null,target:o.target,engine:snapshot.engine,runtime:snapshot.runtime,policy:o.policy,entries,warnings,losses,allowed:permitted,extensions:appearanceCapabilities(d).material.extensions,estimate,limits:['No universal cross-GPU or cross-viewer pixel parity.','Cancellation is checked between stages; synchronous geometry, shaders and exporter work cannot be interrupted mid-call.'],options:o};
}
export function requireFidelity(snapshot){const report=inspectExport(snapshot);if(!report.allowed)throw new Error('Strict fidelity blocks this mesh export. Review and explicitly accept each reported loss, or select geometry-only.');return report;}
export const configurationText=s=>serializeConfiguration(s.configuration);
