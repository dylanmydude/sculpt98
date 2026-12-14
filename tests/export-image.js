import {exportPNG} from '../src/exports/png.js';
import {createExportSnapshot} from '../src/exports/job.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectGeometry} from '../src/configuration/geometry.js';
import {selectMaterial,selectBackground,selectEnvironment} from '../src/configuration/appearance.js';
import {createRenderSession} from '../src/runtime/renderer.js';
const report={checks:[],metrics:[]},output=document.getElementById('results'),assert=(v,m)=>{if(!v)throw new Error(m);};
async function save(name,result){const files={};for(const [path,value] of Object.entries(result.files)){const data=typeof value==='string'?new TextEncoder().encode(value):value;let s='';for(let i=0;i<data.length;i+=32768)s+=String.fromCharCode(...data.subarray(i,i+32768));files[path]=btoa(s);}const response=await fetch('http://127.0.0.1:3024/fixtures',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,files})});assert(response.ok,'Save image fixture');}
try{
 let d=selectEnvironment(selectMaterial(selectGeometry(createDefaultConfiguration(),'sphere'),'ceramic'),'softbox');
 for(const background of ['solid','transparent']){
  const config=selectBackground(d,background),snapshot=createExportSnapshot(config,{target:'png',width:256,height:256}),result=await exportPNG(snapshot),bitmap=await createImageBitmap(result.image),canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();const actual=ctx.getImageData(0,0,256,256).data;
  const refCanvas=document.createElement('canvas'),session=createRenderSession({canvas:refCanvas,configuration:config});session.resize(256,256,1);session.draw();const gl=session.renderer.getContext(),raw=new Uint8Array(actual.length);gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,raw);let max=0,sum=0,edge=0,edgeCompositeMax=0;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){const a=(y*256+x)*4,b=((255-y)*256+x)*4,alpha=actual[a+3]/255;if(alpha>0&&alpha<1)edge++;for(let c=0;c<4;c++){const diff=Math.abs(actual[a+c]-raw[b+c]);if(c===3||alpha===1){max=Math.max(max,diff);sum+=diff;}if(c<3)for(const bg of [0,255])edgeCompositeMax=Math.max(edgeCompositeMax,Math.abs(actual[a+c]*alpha+bg*(1-alpha)-(raw[b+c]*raw[b+3]/255+bg*(1-raw[b+3]/255))));}}
  session.dispose();assert(max<=1,'Opaque colour and alpha parity');assert(edgeCompositeMax<=2,'Transparent edges composite without black fringe');report.checks.push({name:background+' colour/alpha and black/white edge compositing',max,mean:sum/actual.length,edgePixels:edge,edgeCompositeMax});
 }
 const four=selectBackground(d,'transparent'),start=performance.now();output.textContent='Rendering 4096 × 4096…';const result=await exportPNG(createExportSnapshot(four,{target:'png',width:4096,height:4096}));const image=await createImageBitmap(result.image);assert(image.width===4096&&image.height===4096,'4K dimensions');image.close();await save('png-4096',result);report.metrics.push({width:4096,height:4096,ms:performance.now()-start,bytes:result.image.size,estimatedRenderMiB:result.report.estimate.renderBytes/1024**2});report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}finally{output.textContent=JSON.stringify(report,null,2);}
