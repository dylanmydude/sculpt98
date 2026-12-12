import {RibbonRotation} from '../rotation.js';
import {Quaternion,Vector3} from 'three';

const Y=new Vector3(0,1,0);
/** Adapts the unchanged legacy controller to serialized quaternion poses. */
export function createLegacyMotion(document){
  const rotation=new RibbonRotation([0,0,0]),scratch=new Quaternion();
  function reset(quaternion){
    rotation.reset([0,0,0]);rotation.manual.fromArray(quaternion);rotation.current.copy(rotation.manual);rotation.target.copy(rotation.manual);rotation.dragTarget.copy(rotation.manual);
  }
  reset(document.sculpture.transform.quaternion);
  return {
    rotation,reset,
    // Excludes transient pointer tilt and damping, preserving deliberate rotation.
    orientation(){return rotation.manual.clone().premultiply(scratch.setFromAxisAngle(Y,rotation.scrollAngle)).normalize().toArray();},
  };
}
