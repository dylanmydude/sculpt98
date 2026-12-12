import {Mesh,Quaternion,Vector3,Box3,Sphere} from 'three';
import {generateGeometry,geometryCapabilities} from '../geometry/generate.js';
import {createAppearance} from '../appearance/materials.js';
import {appearanceCapabilities} from '../appearance/capabilities.js';
import {cloneConfiguration} from '../configuration/schema.js';

const Y=new Vector3(0,1,0);
/** Owns one configured sculpture. No DOM, UI, persistence, scheduler or editor imports. */
export function createSculpture(configuration){
  let document=cloneConfiguration(configuration),disposed=false,geometryBuilds=1;
  const appearance=createAppearance(document);let material=appearance.update(document);
  let mesh,parts;
  try{parts=generateGeometry(document.sculpture.generator,document.sculpture.modifiers);mesh=new Mesh(parts[0].geometry,material);}
  catch(error){appearance.dispose();throw error;}
  function installParts(next){
    mesh.clear();mesh.geometry=next[0].geometry;mesh.name=next[0].id;mesh.userData.partId=next[0].id;
    for(const part of next.slice(1)){const child=new Mesh(part.geometry,material);child.name=part.id;child.userData.partId=part.id;mesh.add(child);}
  }
  function surface(){material=appearance.update(document);mesh.traverse(o=>{if(o.isMesh)o.material=material;});}
  installParts(parts);surface();
  const turn=new Quaternion();
  const applyTransform=()=>{
    const t=document.sculpture.transform;mesh.position.fromArray(t.position);mesh.quaternion.fromArray(t.quaternion);mesh.scale.fromArray(t.scale);mesh.updateMatrixWorld();
  };
  applyTransform();
  const assertLive=()=>{if(disposed)throw new Error('Sculpture is disposed');};
  return {
    object:mesh,
    get baseMaterial(){return appearance.base;},
    get document(){return cloneConfiguration(document);},
    get diagnostics(){return {geometryBuilds,triangles:parts.reduce((n,p)=>n+(p.geometry.index?.count??p.geometry.attributes.position.count)/3,0),vertices:parts.reduce((n,p)=>n+p.geometry.attributes.position.count,0),parts:parts.length,...appearance.diagnostics,disposed};},
    get bounds(){if(parts.length===1)return mesh.geometry.boundingSphere.clone();const box=new Box3();for(const {geometry:g} of parts){g.computeBoundingBox();box.union(g.boundingBox);}return box.getBoundingSphere(new Sphere());},
    capabilities(){return {geometry:geometryCapabilities(document.sculpture.generator),material:document.sculpture.material.type+'@1',lighting:document.lighting.type+'@1',code:'shared-runtime',gltf:appearanceCapabilities(document).gltf,animation:'legacy-turntable-only',appearance:appearanceCapabilities(document)};},
    update(candidate){
      assertLive();const next=cloneConfiguration(candidate);
      const changed=JSON.stringify(next.sculpture.generator)!==JSON.stringify(document.sculpture.generator)||JSON.stringify(next.sculpture.modifiers)!==JSON.stringify(document.sculpture.modifiers);
      // Construct successfully before replacing/disposal of the previous valid mesh.
      const replacement=changed?generateGeometry(next.sculpture.generator,next.sculpture.modifiers):null;
      if(replacement){const old=parts;parts=replacement;installParts(parts);for(const p of old)p.geometry.dispose();geometryBuilds++;}
      document=next;surface();applyTransform();return {geometry:changed};
    },
    evaluate(timeSeconds=0,{motion=true}={}){
      assertLive();if(!Number.isFinite(timeSeconds)||timeSeconds<0)throw new Error('Time must be finite and nonnegative');
      mesh.quaternion.fromArray(document.sculpture.transform.quaternion);
      if(motion&&document.interaction.motion&&document.interaction.turntable){
        turn.setFromAxisAngle(Y,timeSeconds*.22*document.interaction.speed);mesh.quaternion.premultiply(turn);
      }
      return mesh.quaternion.toArray();
    },
    dispose(){if(disposed)return;disposed=true;mesh.removeFromParent();for(const p of parts)p.geometry.dispose();mesh.clear();appearance.dispose();},
  };
}
