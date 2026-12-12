import * as THREE from 'three';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {createStudio} from '../studio.js';
import {ENVIRONMENTS} from './descriptors.js';
import {legacySettings} from '../configuration/legacy.js';
function physicalStudio(renderer,scene,type){
 if(!THREE.UniformsLib.LTC_FLOAT_1)RectAreaLightUniformsLib.init();const recipe=ENVIRONMENTS[type],room=new THREE.Scene(),lights=[];room.background=new THREE.Color(type==='gallery'?'#15100c':'#030407');
 for(const panel of recipe.panels){const m=new THREE.Mesh(new THREE.PlaneGeometry(...panel.s),new THREE.MeshBasicMaterial({color:new THREE.Color(panel.c).multiplyScalar(panel.power),side:THREE.DoubleSide}));m.position.fromArray(panel.p);m.lookAt(0,0,0);room.add(m);}
 const pmrem=new THREE.PMREMGenerator(renderer);let env;
 try{env=pmrem.fromScene(room,.025,.1,40,{size:256});}finally{pmrem.dispose();room.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});}
 scene.environment=env.texture;
 for(const key of ['key','rim','fill']){const p=recipe[key],light=new THREE.RectAreaLight(p.c,p.power,...p.s);light.position.fromArray(p.p);light.lookAt(0,0,0);scene.add(light);lights.push(light);}
 return {update(p){scene.environmentIntensity=p.intensity;scene.environmentRotation.set(0,p.rotation,0);['key','rim','fill'].forEach((key,i)=>{lights[i].intensity=p[key];});},dispose(){env.dispose();scene.remove(...lights);}};
}
export function createEnvironment(renderer,scene){let type,studio,builds=0;return {update(document){if(type!==document.lighting.type){studio?.dispose();type=document.lighting.type;studio=type==='legacy-studio'?createStudio(renderer,scene):physicalStudio(renderer,scene,type);builds++;}studio.update(type==='legacy-studio'?legacySettings(document):document.lighting.params);},get builds(){return builds;},dispose(){studio?.dispose();}};}
