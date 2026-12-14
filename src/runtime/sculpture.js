import {buildParts} from '../animation/morph.js';
import {evaluate} from '../animation/clip.js';
import {baseBounds,modifierSource} from '../geometry/modifiers.js';
import {Mesh,Quaternion,Vector3,Box3,Sphere} from 'three';
import {generateGeometry,geometryCapabilities} from '../geometry/generate.js';
import {createAppearance} from '../appearance/materials.js';
import {appearanceCapabilities} from '../appearance/capabilities.js';
import {cloneConfiguration} from '../configuration/schema.js';

const Y=new Vector3(0,1,0);
const differs=(a,b)=>a!==b&&JSON.stringify(a)!==JSON.stringify(b);
const shapeChanged=(a,b)=>differs(a.generator,b.generator)||differs(a.modifiers,b.modifiers);

/** Owns one configured sculpture. No DOM, UI, persistence, scheduler or editor imports. */
export function createSculpture(configuration){
  let document=cloneConfiguration(configuration),disposed=false,geometryBuilds=1;
  let frame=document,extent,deform;
  function referenceBounds(d){
    if(!d.sculpture.modifiers.some(m=>m.enabled)||!d.animation.tracks.some(t=>t.target.startsWith('/sculpture/generator/')))return;
    if(extent&&!differs(d.sculpture.generator,document.sculpture.generator))return extent;
    const reference=generateGeometry(d.sculpture.generator);
    try{return baseBounds(reference);}finally{reference.forEach(p=>p.geometry.dispose());}
  }
  const appearance=createAppearance(document);let material=appearance.update(document);
  let mesh,parts;
  try{extent=referenceBounds(document);parts=buildParts(document.sculpture);mesh=new Mesh(parts[0].geometry,material);}
  catch(error){appearance.dispose();throw error;}
  function installParts(next){
    mesh.clear();mesh.geometry=next[0].geometry;
    mesh.morphTargetDictionary=mesh.morphTargetInfluences=undefined;
    if(mesh.geometry.morphAttributes.position)mesh.updateMorphTargets();
    mesh.name=next[0].id;mesh.userData.partId=next[0].id;
    for(const part of next.slice(1)){const child=new Mesh(part.geometry,material);child.name=part.id;child.userData.partId=part.id;mesh.add(child);}
  }
  function surface(){material=appearance.update(frame);mesh.traverse(o=>{if(o.isMesh)o.material=material;});}
  installParts(parts);surface();
  const turn=new Quaternion();
  const applyTransform=()=>{
    const t=frame.sculpture.transform;
    if(frame.sculpture.morph)mesh.traverse(o=>{o.morphTargetInfluences[0]=frame.sculpture.morph.weight;});
    mesh.position.fromArray(t.position);mesh.quaternion.fromArray(t.quaternion);mesh.scale.fromArray(t.scale);mesh.updateMatrixWorld();
  };
  applyTransform();
  const assertLive=()=>{if(disposed)throw new Error('Sculpture is disposed');};
  return {
    object:mesh,
    get baseMaterial(){return appearance.base;},
    get sampledLighting(){return frame.lighting;},
    get sampledExposure(){return frame.render.exposure;},
    get document(){return cloneConfiguration(document);},
    get diagnostics(){return {geometryBuilds,triangles:parts.reduce((n,p)=>n+(p.geometry.index?.count??p.geometry.attributes.position.count)/3,0),vertices:parts.reduce((n,p)=>n+p.geometry.attributes.position.count,0),parts:parts.length,...appearance.diagnostics,disposed};},
    get bounds(){if(parts.length===1)return mesh.geometry.boundingSphere.clone();const box=new Box3();for(const {geometry:g} of parts){g.computeBoundingBox();box.union(g.boundingBox);}return box.getBoundingSphere(new Sphere());},
    capabilities(){return {geometry:geometryCapabilities(document.sculpture.generator),material:document.sculpture.material.type+'@1',lighting:document.lighting.type+'@1',code:'shared-runtime',gltf:appearanceCapabilities(document).gltf,animation:'absolute-time-v1',appearance:appearanceCapabilities(document)};},
    update(candidate,build=buildParts){
      assertLive();const next=cloneConfiguration(candidate);
      // Base bounds drive modifiers and camera fit even when the sampled shape matches.
      const changed=shapeChanged(next.sculpture,document.sculpture)||
        shapeChanged(frame.sculpture,document.sculpture)||
        differs(next.sculpture.morph?.generator,document.sculpture.morph?.generator);
      const bounds=referenceBounds(next);
      // Construct successfully before replacing/disposal of the previous valid mesh.
      const replacement=changed?build(next.sculpture):null;
      if(replacement){const old=parts;parts=replacement;installParts(parts);for(const p of old)p.geometry.dispose();geometryBuilds++;}
      deform=undefined;extent=bounds;document=frame=next;surface();applyTransform();return {geometry:changed};
    },
    evaluate(timeSeconds=0,{motion=true}={}){
      assertLive();if(!Number.isFinite(timeSeconds)||timeSeconds<0)throw new Error('Time must be finite and nonnegative');
      if(document.animation.tracks.length){
        const next=evaluate(document,timeSeconds),a=frame.sculpture,b=next.sculpture;
        if(shapeChanged(a,b)){
          if(!extent&&a.generator===b.generator){
            if(!deform){
              const source=generateGeometry(b.generator);
              try{deform=modifierSource(source);}finally{source.forEach(p=>p.geometry.dispose());}
            }
            deform(parts,b.modifiers);
          }else{
            const replacement=generateGeometry(b.generator,b.modifiers,extent);
            const old=parts;parts=replacement;installParts(parts);geometryBuilds++;
            for(const p of old)p.geometry.dispose();
          }
        }
        frame=next;
        if(a.material!==b.material)surface();
        applyTransform();
        return mesh.quaternion.toArray();
      }
      mesh.quaternion.fromArray(document.sculpture.transform.quaternion);
      if(motion&&document.interaction.motion&&document.interaction.turntable){
        turn.setFromAxisAngle(Y,timeSeconds*.22*document.interaction.speed);mesh.quaternion.premultiply(turn);
      }
      return mesh.quaternion.toArray();
    },
    dispose(){if(disposed)return;disposed=true;deform=undefined;mesh.removeFromParent();for(const p of parts)p.geometry.dispose();mesh.clear();appearance.dispose();},
  };
}
