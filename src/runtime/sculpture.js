import {Mesh,Quaternion,Vector3} from 'three';
import {buildRibbon} from '../geometry.js';
import {createPearlMaterial} from '../studio.js';
import {cloneConfiguration} from '../configuration/schema.js';
import {legacySettings} from '../configuration/legacy.js';

const Y=new Vector3(0,1,0);
/** Owns one legacy sculpture. No DOM, UI, persistence, scheduler or editor imports. */
export function createSculpture(configuration){
  let document=cloneConfiguration(configuration),disposed=false,geometryBuilds=1;
  const pearl=createPearlMaterial();
  let mesh;
  try{mesh=new Mesh(buildRibbon({...document.sculpture.generator.params,...document.sculpture.generator.resolution}),pearl.material);}
  catch(error){pearl.dispose();throw error;}
  mesh.name='ribbon';pearl.update(legacySettings(document));
  const turn=new Quaternion();
  const applyTransform=()=>{
    const t=document.sculpture.transform;mesh.position.fromArray(t.position);mesh.quaternion.fromArray(t.quaternion);mesh.scale.fromArray(t.scale);mesh.updateMatrixWorld();
  };
  applyTransform();
  const assertLive=()=>{if(disposed)throw new Error('Sculpture is disposed');};
  return {
    object:mesh,
    get document(){return cloneConfiguration(document);},
    get diagnostics(){return {geometryBuilds,triangles:mesh.geometry.index.count/3,vertices:mesh.geometry.attributes.position.count,disposed};},
    get bounds(){return mesh.geometry.boundingSphere.clone();},
    capabilities(){return {geometry:'ribbon@1',material:'legacy-film@1',lighting:'legacy-studio@1',code:'shared-runtime',gltf:{supported:false,reasons:['Custom film grading and reflection gain','Rectangular lights and PMREM environment','Bloom and tone mapping']},animation:'legacy-turntable-only'};},
    update(candidate){
      assertLive();const next=cloneConfiguration(candidate);
      const changed=JSON.stringify(next.sculpture.generator)!==JSON.stringify(document.sculpture.generator);
      // Construct successfully before replacing/disposal of the previous valid mesh.
      const replacement=changed?buildRibbon({...next.sculpture.generator.params,...next.sculpture.generator.resolution}):null;
      if(replacement){const old=mesh.geometry;mesh.geometry=replacement;old.dispose();geometryBuilds++;}
      pearl.update(legacySettings(next));document=next;applyTransform();return {geometry:changed};
    },
    evaluate(timeSeconds=0,{motion=true}={}){
      assertLive();if(!Number.isFinite(timeSeconds)||timeSeconds<0)throw new Error('Time must be finite and nonnegative');
      mesh.quaternion.fromArray(document.sculpture.transform.quaternion);
      if(motion&&document.interaction.motion&&document.interaction.turntable){
        turn.setFromAxisAngle(Y,timeSeconds*.22*document.interaction.speed);mesh.quaternion.premultiply(turn);
      }
      return mesh.quaternion.toArray();
    },
    dispose(){if(disposed)return;disposed=true;mesh.removeFromParent();mesh.geometry.dispose();pearl.dispose();},
  };
}
