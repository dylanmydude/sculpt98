import {exhibit} from '../demo/exhibits.js';
import {retime} from '../src/animation/author.js';
import {addModifier} from '../src/configuration/geometry.js';
import {createExportSnapshot} from '../src/exports/job.js';
import {exportVideo} from '../src/exports/video.js';
import {supportsVideo,videoFrameAt,codecs,maxQueue} from '../src/exports/video-plan.js';
import {createRenderSession} from '../src/runtime/renderer.js';
import {save} from './save-fixture.js';

const results=document.getElementById('results');
const report={browser:navigator.userAgent,checks:[],support:{},clips:[]};
const assert=(v,msg)=>{if(!v)throw new Error(msg);};
const show=()=>results.textContent=JSON.stringify(report,null,2);
const probe=async options=>{
 const entries=await Promise.all(Object.keys(codecs).map(async codec=>[codec,await supportsVideo({...options,codec})]));
 return Object.fromEntries(entries);
};

async function playback(video,duration){
 const el=document.createElement('video'),url=URL.createObjectURL(video);
 try{
   await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(new Error('Video metadata timeout')),12000);
     el.onloadeddata=()=>{clearTimeout(timer);resolve();};
     el.onerror=()=>{clearTimeout(timer);reject(new Error('Playback unavailable'));};
     el.muted=true;el.preload='auto';el.src=url;
   });
   assert(Math.abs(el.duration-duration)<.05,'Incorrect player duration '+el.duration);
   return {width:el.videoWidth,height:el.videoHeight,duration:el.duration};
 }finally{el.removeAttribute('src');el.load();URL.revokeObjectURL(url);}
}

async function references(name,snapshot){
 const {configuration,options:o}=snapshot;
 const canvas=document.createElement('canvas'),session=createRenderSession({canvas,configuration});
 const files={};
 try{
   session.resize(o.width,o.height,1);
   for(const i of [0,1,Math.floor(o.frames/2),o.frames-1,o.frames]){
     session.draw({time:i===o.frames?o.end:videoFrameAt(o,i).time});
     files['ref-'+i+'.png']=canvas.toDataURL().split(',')[1];
   }
   const response=await fetch('http://127.0.0.1:3024/fixtures',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,files})});
   assert(response.ok,'Could not save raw frame references');
 }finally{session.dispose();}
}

try{
 const reference={width:1920,height:1080,fps:30,bitrate:10000000,duration:10};
 const small={width:320,height:180,fps:24,bitrate:850000,duration:1};
 for(const options of [small,reference,{...reference,fps:60}]){
   report.support[options.height+'p'+options.fps]=await probe(options);
 }
 show();
 const codec=Object.keys(codecs).find(k=>report.support['180p24'][k]);
 if(!codec)throw new Error('No WebCodecs encoder available');
 const source=exhibit('liquid-1');
 const job=createExportSnapshot(source,{target:'video',codec,...small});
 await exportVideo(job,{memoryBudget:1}).then(()=>assert(false,'budget'),e=>assert(/budget/.test(e.message),'Wrong budget failure'));
 for(const at of [1,7,21]){
   const controller=new AbortController();
   await exportVideo(job,{signal:controller.signal,onFrame:i=>{if(i===at)controller.abort();}})
    .then(()=>assert(false,'Cancellation ignored'),e=>assert(e.name==='AbortError',e.message));
 }
 report.checks.push('Allocation preflight and three cancellations before successful re-encode');
 for(const key of Object.keys(codecs))if(report.support['180p24'][key]){
   const test=await exportVideo(createExportSnapshot(source,{target:'video',codec:key,...small}));
   report.checks.push({codec:key,playback:await playback(test.video,1)});
 }
 show();
 const preferred=Object.keys(codecs).find(k=>report.support['1080p30'][k]);
 if(!preferred)throw new Error('No reference encoder');
 const portrait={width:720,height:1280,bitrate:6500000,fps:24,duration:5};
 const square={width:720,height:720,bitrate:5500000,fps:60,duration:4};
 const recipes=[
   ['mercury','liquid-1',reference,preferred],
   ['nautilus','shell-1',portrait,(await probe(portrait)).avc?'avc':preferred],
   ['pleats','origami-2',square,(await probe(square)).vp8?'vp8':preferred]
 ];
 // A separate long run keeps review videos intact and avoids a high-resolution stress
 // load on small devices. Cross several keyframe/flush boundaries before cancelling.
 if(new URLSearchParams(location.search).has('stress')){
   const plan={...small,duration:60,fps:30};
   const chosen=Object.keys(codecs).find(k=>report.support['180p24'][k]&&report.support['1080p30'][k])??codec;
   const snapshot=createExportSnapshot(source,{target:'video',codec:chosen,...plan});
   const saved=JSON.stringify(source),controller=new AbortController();
   const milestones=[];
   await exportVideo(snapshot,{signal:controller.signal,onFrame:i=>{if(i===901)controller.abort();}})
     .then(()=>assert(false,'Long job cancellation ignored'),e=>assert(e.name==='AbortError',e.message));
   const retry=await exportVideo(snapshot,{onFrame:i=>{if(i%300===0)milestones.push(i);}});
   const decoded=await playback(retry.video,60),stats=retry.report.video;
   assert(stats.closedFrames===1800&&stats.frames===1800&&stats.peakQueue<=maxQueue,'Long job resource limits');
   assert(milestones.length===6&&JSON.stringify(source)===saved,'Long job progress or mutation');
   report.stress={cancelAt:901,milestones,decoded,...stats};
 }else for(const [id,study,params,codec] of recipes){
   let d=exhibit(study);
   if(id==='mercury'){d=addModifier(d,'twist');d.sculpture.modifiers[0].params.angle=.5;}
   retime(d,params.duration);d.render.quality.maxPixels=params.width*params.height;
   const before=JSON.stringify(d);
   const snapshot=createExportSnapshot(d,{target:'video',codec,...params});
   const name='m8-'+id;
   const r=await exportVideo(snapshot,{progress:message=>{report.progress=name+' '+message;show();}});
   const v=r.report.video,o=snapshot.options;
   assert(v.frames===o.frames&&v.closedFrames===o.frames&&v.peakQueue<=maxQueue,'Queue or frame leak');
   assert(JSON.stringify(d)===before&&r.report.estimate.video.matchingEndpoints,'Mutation or loop mismatch');
   const decoded=await playback(r.video,o.duration);
   assert(decoded.width===o.width&&decoded.height===o.height,'Playback dimensions');
   await save(name,r);
   await references(name,snapshot);
   report.clips.push({name,decoded,...v,estimatedBytes:r.report.estimate.video.workingBytes});
 }
 delete report.progress;report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}
show();
