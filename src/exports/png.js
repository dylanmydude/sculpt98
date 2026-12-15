import {createRenderSession} from '../runtime/renderer.js';
import {cloneConfiguration} from '../configuration/schema.js';
import {checkpoint,inspectExport,configurationText} from './job.js';
import {finishPackage} from './files.js';
export async function exportPNG(snapshot,context={}){
 const report=inspectExport(snapshot),{options:o}=snapshot,config=cloneConfiguration(snapshot.configuration),canvas=document.createElement('canvas');let session;
 // Conservative default cap, independent from the editor's render resources.
 const budget=context.memoryBudget??2*1024**3;
 if(report.estimate.renderBytes>budget)throw new Error('Estimated rendering memory exceeds export budget; reduce resolution or multisampling.');
 await checkpoint(context,'Allocating isolated PNG renderer');
 try{
  config.render.quality.maxPixels=o.width*o.height;config.render.quality.maxDpr=1;
  session=createRenderSession({canvas,configuration:config});const gl=session.renderer.getContext(),max=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),gl.getParameter(gl.MAX_TEXTURE_SIZE)),dims=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  if(o.width>max||o.height>max||o.width>dims[0]||o.height>dims[1])throw new Error('Requested image exceeds this GPU framebuffer limit');
  if(session.sculpture.diagnostics.vertices>500000)throw new Error('Geometry exceeds PNG export budget');
  await checkpoint(context,'Rendering '+o.width+' × '+o.height);session.resize(o.width,o.height,1);session.draw({time:o.time});
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw new Error('GPU could not render this size; reduce resolution');
  // Copy in the same task: the runtime deliberately does not preserve its drawing buffer.
  const image=document.createElement('canvas');image.width=o.width;image.height=o.height;image.getContext('2d').drawImage(canvas,0,0);
  const blob=await new Promise((resolve,reject)=>image.toBlob(v=>v?resolve(v):reject(new Error('PNG encoder returned no data')),'image/png'));
  // Retire both canvases and the GPU allocation before hashing and zipping a large image.
  image.width=image.height=1;session.dispose();session=null;canvas.width=canvas.height=1;
  await checkpoint(context,'Preparing image preview');report.image={width:o.width,height:o.height,bytes:blob.size,alpha:config.background.type==='transparent',framing:config.camera.framing};
  const result=await finishPackage({'sculpture.png':new Uint8Array(await blob.arrayBuffer()),'configuration.json':configurationText(snapshot),'README.txt':'Sculpt98 PNG of the current view. Read fidelity.json for transparent bloom-free and raster-glass limits. A companion configuration records the camera and appearance.\n'},report,{three:'0.187.0'},context);
  return {...result,image:blob};
 }finally{session?.dispose();canvas.width=canvas.height=1;}
}
