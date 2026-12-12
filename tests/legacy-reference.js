// Fixed-view baseline pipeline transcribed from commit 5c849c7 src/app.js.
// Deliberately has no configuration/runtime/editor imports.
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {buildRibbon,VARIATIONS} from '../src/geometry.js';
import {createStudio,createPearlMaterial} from '../src/studio.js';
export function legacyReference(canvas){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=1;renderer.info.autoReset=false;
  renderer.setPixelRatio(1);renderer.setSize(256,256,false);
  const scene=new THREE.Scene();scene.background=new THREE.Color('#070810');
  const camera=new THREE.PerspectiveCamera(36,1,.1,100),studio=createStudio(renderer,scene),pearl=createPearlMaterial();
  const mesh=new THREE.Mesh(new THREE.BufferGeometry(),pearl.material);scene.add(mesh);
  const target=new THREE.WebGLRenderTarget(256,256,{type:THREE.HalfFloatType,samples:Math.min(4,renderer.capabilities.maxSamples)});
  const composer=new EffectComposer(renderer,target);composer.addPass(new RenderPass(scene,camera));const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.16,.55,1.1);composer.addPass(bloom);composer.addPass(new OutputPass());
  return {renderer,update(config){const geometry=buildRibbon(config);mesh.geometry.dispose();mesh.geometry=geometry;pearl.update(config);studio.update(config);mesh.rotation.set(...VARIATIONS[config.variation].pose);camera.position.z=Math.max(8.8,geometry.boundingSphere.radius*1.06/Math.sin(THREE.MathUtils.degToRad(18)));camera.updateProjectionMatrix();bloom.strength=config.bloom;bloom.threshold=config.bloomThreshold;bloom.enabled=config.bloom>.001;},draw(){renderer.info.reset();composer.render();},dispose(){mesh.geometry.dispose();pearl.dispose();studio.dispose();for(const pass of composer.passes)pass.dispose?.();composer.dispose();renderer.dispose();renderer.forceContextLoss();}};
}
