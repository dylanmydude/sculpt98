import {GEOMETRIES,advancedFamilies,MODIFIERS,defaults} from '../geometry/descriptors.js';
import {cloneConfiguration} from './schema.js';
import {createDefaultConfiguration,poseQuaternion} from './legacy.js';
export function promote(document){const d=cloneConfiguration(document);if(d.schemaVersion==='1.0.0')d.schemaVersion=d.runtimeVersion='1.1.0';return d;}
export function selectGeometry(document,type,preset=0){
 const d=promote(document);if(type==='ribbon'){const legacy=createDefaultConfiguration();d.sculpture.generator=legacy.sculpture.generator;d.sculpture.transform.quaternion=legacy.sculpture.transform.quaternion;}
 else {const descriptor=GEOMETRIES[type];if(!descriptor)throw new Error('Unknown geometry family');if(Object.hasOwn(advancedFamilies,type))d.schemaVersion=d.runtimeVersion='1.4.0';const selected=descriptor.presets[preset];if(!selected)throw new Error('Unknown geometry preset');d.sculpture.generator={type,version:descriptor.version,params:{...defaults(descriptor.params),...selected.params},resolution:defaults(descriptor.resolution)};d.sculpture.transform.quaternion=poseQuaternion(selected.pose??[.3,-.4,.06]);d.metadata={name:descriptor.label+' / '+selected.name,description:'Procedural '+descriptor.label+' sculpture'};}
 return cloneConfiguration(d);
}
export function addModifier(document,type){const descriptor=MODIFIERS[type];if(!descriptor)throw new Error('Unknown modifier');const d=promote(document);let id=1;while(d.sculpture.modifiers.some(m=>m.id===`modifier-${id}`))id++;d.sculpture.modifiers.push({id:`modifier-${id}`,type,version:1,enabled:true,extent:'base-bounds',params:defaults(descriptor.params)});return cloneConfiguration(d);}
