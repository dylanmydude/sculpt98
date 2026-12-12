import {Quaternion,Vector3} from 'three';
import {createRenderSession} from '../src/runtime/renderer.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectGeometry} from '../src/configuration/geometry.js';
import {GEOMETRIES} from '../src/geometry/descriptors.js';
import {selectMaterial,selectFinish,selectEnvironment,selectBackground} from '../src/configuration/appearance.js';
const report={surfaces:[],composites:[],performance:[]},output=document.getElementById('results'),canvas=document.getElementById('canvas'),gallery=document.getElementById('gallery');let session;
const assert=(v,m)=>{if(!v)throw new Error(m);},median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)],yieldFrame=()=>new Promise(r=>setTimeout(r,0));
function card(name,source){const figure=document.createElement('figure'),caption=document.createElement('figcaption'),img=document.createElement('img');caption.textContent=name;img.alt=name;img.src=source;figure.append(caption,img);gallery.append(figure);}
try{
 const base=selectBackground(selectEnvironment(selectGeometry(createDefaultConfiguration(),'sphere'),'softbox'),'gradient');base.render.bloom.enabled=false;
 session=createRenderSession({canvas,configuration:base});session.resize(256,256,1);const gl=session.renderer.getContext();
 const read=()=>{session.draw();gl.finish();const p=new Uint8Array(256*256*4);gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;};
 for(const type of ['ribbon',...Object.keys(GEOMETRIES)])for(const finish of ['brushed','ribbed']){
  let d=selectFinish(selectMaterial(selectGeometry(base,type),'chrome'),finish);d.sculpture.finish.params.scale=2.25;d.sculpture.finish.params.orientation=.72;
  const initial=new Quaternion().fromArray(d.sculpture.transform.quaternion),turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),.85);d.sculpture.transform.quaternion=turn.multiply(initial).toArray();session.update(d);const pixels=read();assert(pixels.some((v,i)=>i%4!==3&&v>100),'Visible highlights '+type);
  card(type+' · '+finish+' · rotated / fractional UV repeat',canvas.toDataURL());report.surfaces.push({type,finish,geometryBuilds:session.diagnostics.geometryBuilds});await yieldFrame();
 }
 for(const [type,preset] of [['ceramic',0],['glass',0],['glass',1],['emissive',0]]){
  const d=selectBackground(selectMaterial(base,type,preset),'transparent');session.update(d);const pixels=read();assert(pixels[3]===0,'Clear alpha '+type);const alpha=[...pixels].filter((v,i)=>i%4===3);assert(Math.max(...alpha)>0,'Nonempty alpha '+type);
  for(const background of ['#000000','#ffffff','checkerboard']){const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d');for(let y=0;y<256;y+=16)for(let x=0;x<256;x+=16){ctx.fillStyle=background==='checkerboard'?((x/16+y/16)%2?'#fff':'#555'):background;ctx.fillRect(x,y,16,16);}ctx.drawImage(canvas,0,0);card(type+' '+preset+' over '+background,c.toDataURL());report.composites.push({type,preset,background});}await yieldFrame();
 }
 // Warm steady-state frame measurements exclude PMREM construction, material compilation and readback.
 for(const [material,finish] of [['chrome','polished'],['aluminium','brushed'],['glass','polished'],['pearlescent','hammered']]){
  session.resize(640,640,1);session.update(selectFinish(selectMaterial(base,material),finish));const times=[];for(let i=0;i<26;i++){const t=performance.now();session.draw();gl.finish();if(i>=8)times.push(performance.now()-t);}report.performance.push({material,finish,resolution:'640 × 640 DPR 1',warmFrames:8,samples:18,drawAndGpuFinishMedianMs:median(times)});await yieldFrame();
 }
 report.status='PASS';
}catch(e){report.status='FAIL';report.error=e.stack;}finally{session?.dispose();output.textContent=JSON.stringify(report,null,2);}
