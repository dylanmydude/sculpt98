import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {createEnvironment} from '../appearance/environments.js';
import {appearanceCapabilities} from '../appearance/capabilities.js';
import {createSculpture} from './sculpture.js';
import {cloneConfiguration} from '../configuration/schema.js';
import {legacySettings} from '../configuration/legacy.js';

/** An explicit render session. Host supplies a canvas, dimensions, time and scheduling. */
export function createRenderSession({canvas,configuration,renderer:hostRenderer}){
  const hostState=hostRenderer?{toneMapping:hostRenderer.toneMapping,exposure:hostRenderer.toneMappingExposure,colorSpace:hostRenderer.outputColorSpace,autoReset:hostRenderer.info.autoReset,clear:hostRenderer.getClearColor(new THREE.Color()),alpha:hostRenderer.getClearAlpha()}:null;
  let document=cloneConfiguration(configuration),renderer,composer,studio,sculpture,bloom,disposed=false;
  // Frame the base document, independent of the last sampled procedural frame.
  let baseRadius,width=1,height=1,dpr=1,requestedDpr=1,frames=0,pendingQuery=null,queryActive=false,gpuExt;
  let cpuTotal=0,gpuTotal=0,gpuSamples=0,updateMs=0;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const viewEuler=new THREE.Euler(),look=new THREE.Vector3(),direction=new THREE.Vector3();
  const assertLive=()=>{if(disposed)throw new Error('Render session is disposed');};
  function fitCamera(){
    const c=document.camera;camera.fov=c.fov;camera.near=c.near;camera.far=c.far;camera.aspect=width/height;
    camera.position.fromArray(c.position);camera.up.fromArray(c.up);look.fromArray(c.target);
    if(c.framing==='fit'){
      const transform=document.sculpture.transform;
      const radius=baseRadius*Math.max(...transform.scale);
      const distance=Math.max(8.8,radius*1.06/Math.sin(THREE.MathUtils.degToRad(c.fov/2)))/Math.min(1,camera.aspect);
      direction.copy(camera.position).sub(look).normalize();camera.position.copy(look).addScaledVector(direction,distance);
    }
    camera.lookAt(look);camera.updateProjectionMatrix();
  }
  let backgroundKey='',backgroundTexture;
  function surface(){
    studio.update(document);
    const bg=document.background,key=JSON.stringify(bg);
    if(key!==backgroundKey){backgroundTexture?.dispose();backgroundTexture=null;backgroundKey=key;
      if(bg.type==='gradient'){const data=new Uint8Array(2*256*4),top=new THREE.Color(bg.top),bottom=new THREE.Color(bg.bottom),c=new THREE.Color();for(let y=0;y<256;y++){c.copy(bottom).lerp(top,y/255).convertLinearToSRGB();for(let x=0;x<2;x++){const i=(y*2+x)*4;data[i]=Math.round(c.r*255);data[i+1]=Math.round(c.g*255);data[i+2]=Math.round(c.b*255);data[i+3]=255;}}backgroundTexture=new THREE.DataTexture(data,2,256,THREE.RGBAFormat);backgroundTexture.colorSpace=THREE.SRGBColorSpace;backgroundTexture.magFilter=THREE.LinearFilter;backgroundTexture.needsUpdate=true;}
    }
    scene.background=bg.type==='solid'?new THREE.Color(bg.color):bg.type==='environment'?scene.environment:bg.type==='gradient'?backgroundTexture:null;
    scene.backgroundRotation.copy(scene.environmentRotation);scene.backgroundIntensity=scene.environmentIntensity;
    renderer.setClearColor(0x000000,0);
    renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=document.render.exposure;renderer.outputColorSpace=THREE.SRGBColorSpace;
    const b=document.render.bloom;bloom.strength=b.strength;bloom.threshold=b.threshold;bloom.radius=b.radius;bloom.enabled=b.enabled&&b.strength>.001&&document.background.type!=='transparent'&&document.render.mode==='lit';
  }
  function dispose(){
    if(disposed)return;disposed=true;
    if(queryActive){renderer.getContext().endQuery(gpuExt.TIME_ELAPSED_EXT);queryActive=false;}
    if(pendingQuery){renderer.getContext().deleteQuery(pendingQuery);pendingQuery=null;}
    sculpture?.dispose();studio?.dispose();backgroundTexture?.dispose();scene.environment=null;scene.background=null;
    if(composer){for(const pass of composer.passes)pass.dispose?.();composer.dispose();}
    if(hostRenderer){renderer.toneMapping=hostState.toneMapping;renderer.toneMappingExposure=hostState.exposure;renderer.outputColorSpace=hostState.colorSpace;renderer.info.autoReset=hostState.autoReset;renderer.setClearColor(hostState.clear,hostState.alpha);}else{renderer?.dispose();renderer?.forceContextLoss();}
  }
  try{
    renderer=hostRenderer??new THREE.WebGLRenderer({canvas,antialias:document.render.quality.antialias,alpha:true,premultipliedAlpha:false,powerPreference:'high-performance'});
    renderer.info.autoReset=false;
    studio=createEnvironment(renderer,scene);sculpture=createSculpture(document);scene.add(sculpture.object);baseRadius=sculpture.bounds.radius;
    const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:Math.min(document.render.quality.samples,renderer.capabilities.maxSamples)});
    composer=new EffectComposer(renderer,target);composer.addPass(new RenderPass(scene,camera));
    bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.16,.55,1.1);composer.addPass(bloom);composer.addPass(new OutputPass());
    gpuExt=renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2');surface();fitCamera();
  }catch(error){dispose();throw error;}
  function resize(w,h,pixelRatio=1){
    assertLive();if(!Number.isFinite(w)||!Number.isFinite(h)||!Number.isFinite(pixelRatio)||w<=0||h<=0||pixelRatio<=0)throw new Error('Invalid render dimensions');
    width=w;height=h;requestedDpr=pixelRatio;const q=document.render.quality;
    dpr=Math.min(pixelRatio,q.maxDpr,Math.sqrt(q.maxPixels/(w*h)));
    renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);composer.setPixelRatio(dpr);composer.setSize(w,h);fitCamera();
  }
  function draw({orientation,offset,time,motion=true}={}){
    assertLive();
    if(time!==undefined){
      sculpture.evaluate(time,{motion});
      if(document.animation.tracks.length){
        studio.update({...document,lighting:sculpture.sampledLighting});
        scene.backgroundRotation.copy(scene.environmentRotation);
        scene.backgroundIntensity=scene.environmentIntensity;
        renderer.toneMappingExposure=sculpture.sampledExposure;
      }
    }
    if(offset)sculpture.object.quaternion.premultiply(offset);
    if(orientation)sculpture.object.quaternion.fromArray(orientation);
    const gl=renderer.getContext();
    if(pendingQuery&&gl.getQueryParameter(pendingQuery,gl.QUERY_RESULT_AVAILABLE)){
      if(!gl.getParameter(gpuExt.GPU_DISJOINT_EXT)){gpuTotal+=gl.getQueryParameter(pendingQuery,gl.QUERY_RESULT)/1e6;gpuSamples++;}
      gl.deleteQuery(pendingQuery);pendingQuery=null;
    }
    if(gpuExt&&!pendingQuery&&frames>8&&frames%12===0){pendingQuery=gl.createQuery();gl.beginQuery(gpuExt.TIME_ELAPSED_EXT,pendingQuery);queryActive=true;}
    renderer.info.reset();const start=performance.now();
    try{composer.render();}finally{if(queryActive){gl.endQuery(gpuExt.TIME_ELAPSED_EXT);queryActive=false;}}
    if(frames>=8)cpuTotal+=performance.now()-start;frames++;
  }
  return {
    canvas,scene,camera,renderer,sculpture,
    get document(){return cloneConfiguration(document);},
    update(candidate,build){
      assertLive();const next=cloneConfiguration(candidate);
      if(next.render.quality.antialias!==document.render.quality.antialias||next.render.quality.samples!==document.render.quality.samples)throw new Error('Antialias/sample changes require a new render session');
      const start=performance.now();const qualityChanged=next.render.quality.maxDpr!==document.render.quality.maxDpr||next.render.quality.maxPixels!==document.render.quality.maxPixels;
      const changed=sculpture.update(next,build);if(changed.geometry)baseRadius=sculpture.bounds.radius;document=next;surface();if(qualityChanged)resize(width,height,requestedDpr);else fitCamera();updateMs=performance.now()-start;return changed;
    },
    resize,draw,
    get diagnostics(){
      viewEuler.setFromQuaternion(sculpture.object.quaternion);
      return {frames,dpr,width,height,cpuMs:frames>8?cpuTotal/(frames-8):null,gpuMs:gpuSamples?gpuTotal/gpuSamples:null,updateMs,
        environmentBuilds:studio.builds,appearance:appearanceCapabilities(document),drawCalls:renderer.info.render.calls,view:[viewEuler.x,viewEuler.y,viewEuler.z].map(x=>Math.round(THREE.MathUtils.radToDeg(x))),
        memory:{...renderer.info.memory},programs:renderer.info.programs?.length??0,pendingQueries:pendingQuery?1:0,...sculpture.diagnostics,disposed};
    },
    dispose,
  };
}
