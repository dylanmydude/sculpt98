import {meshClip} from './tracks.js';
import {Group,PerspectiveCamera,MeshStandardMaterial,QuaternionKeyframeTrack,AnimationClip,Quaternion,Vector3} from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {createSculpture} from '../runtime/sculpture.js';
import {bakeMaterial} from './bake.js';
import {checkpoint,requireFidelity,configurationText} from './job.js';
import {finishPackage} from './files.js';
export async function exportMesh(snapshot,context={}){
 const report=requireFidelity(snapshot),{configuration:d,options:o}=snapshot;let sculpture,baked;
 await checkpoint(context,'Evaluating mesh and modifiers');
 try{
  if(d.sculpture.morph){
    const {params,resolution:r}=d.sculpture.generator;
    const vertices=(r.segments+1)*((r.section??r.rings)+1)*(params.count??1);
    report.morph={targetsPerPart:1,vertices,bytes:vertices*24};
    if(vertices*24>4*1024**2)throw new Error('Morph target exceeds 4 MiB budget');
  }
  sculpture=createSculpture(d);const counts=sculpture.diagnostics;if(counts.vertices>500000||counts.triangles>1000000)throw new Error('Mesh exceeds export geometry budget');
  const baseRadius=sculpture.bounds.radius;
  sculpture.evaluate(o.time);sculpture.object.updateMatrixWorld(true);
  const {vertices,triangles,parts}=sculpture.diagnostics;
  const capabilities=sculpture.capabilities().geometry;
  report.geometry={vertices,triangles,parts,generator:capabilities.generator,partIds:capabilities.parts,topology:capabilities.topology,uv:capabilities.uv,resolution:d.sculpture.generator.resolution};
  await checkpoint(context,'Baking procedural maps');
  baked=o.policy==='geometry-only'?{material:new MeshStandardMaterial({color:0xaaaaaa,side:sculpture.baseMaterial.side}),dispose(){this.material.dispose();}}:bakeMaterial(sculpture.baseMaterial);
  const object=sculpture.object.clone();object.traverse(part=>{if(part.isMesh)part.material=baked.material;});
  const root=new Group();root.name='Ribbon Sculpture export';root.add(object);
  const camera=new PerspectiveCamera(d.camera.fov,o.width/o.height,d.camera.near,d.camera.far);camera.name='Configured camera';camera.position.fromArray(d.camera.position);camera.up.fromArray(d.camera.up);const target=new Vector3().fromArray(d.camera.target);
  if(d.camera.framing==='fit'){const radius=baseRadius*Math.max(...d.sculpture.transform.scale),distance=Math.max(8.8,radius*1.06/Math.sin(d.camera.fov*Math.PI/360))/Math.min(1,camera.aspect);camera.position.sub(target).normalize().multiplyScalar(distance).add(target);}camera.lookAt(target);camera.updateProjectionMatrix();root.add(camera);
  const animations=[];
  if(d.animation.tracks.length){
    const clip=meshClip(object,d.animation,o);
    if(clip)animations.push(clip);
  }
  if(o.includeRotation&&d.interaction.turntable&&d.interaction.motion){const times=[],values=[],base=new Quaternion().fromArray(d.sculpture.transform.quaternion),turn=new Quaternion(),axis=new Vector3(0,1,0),steps=Math.ceil(o.duration*30);for(let i=0;i<=steps;i++){const t=i/steps*o.duration;times.push(t);values.push(...turn.setFromAxisAngle(axis,(o.time+t)*.22*d.interaction.speed).multiply(base).toArray());}animations.push(new AnimationClip('Legacy turntable',o.duration,[new QuaternionKeyframeTrack(object.uuid+'.quaternion',times,values)]));}
  await checkpoint(context,'Encoding '+o.target.toUpperCase());
  const result=await new GLTFExporter().parseAsync(root,{binary:o.target==='glb',animations,onlyVisible:true});
  await checkpoint(context,'Writing asset and fidelity report');
  const gltf=o.target==='glb'?JSON.parse(new TextDecoder().decode(new Uint8Array(result,20,new DataView(result).getUint32(12,true)))):result;report.extensions=gltf.extensionsUsed??[];report.extensionsRequired=gltf.extensionsRequired??[];
  report.animationClips=animations.length;
  const files={'configuration.json':configurationText(snapshot),'README.txt':'Model asset export. Read fidelity.json for each track and selected static time. Playback speed is baked into transform and weight channels. The viewer controls looping and autoplay. Lighting, background and postprocessing require the receiving viewer. configuration.json preserves the editable recipe. glTF uses embedded data URIs for buffers/images. Map baking preserves 256px UV detail, not arbitrary shader effects.\n'};
  if(o.target==='glb')files['sculpture.glb']=new Uint8Array(result);else files['sculpture.gltf']=JSON.stringify(result,null,2);
  return await finishPackage(files,report,{three:'0.187.0'},context);
 }finally{baked?.dispose();sculpture?.dispose();}
}
