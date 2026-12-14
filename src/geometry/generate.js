import {vertexFamilies} from '../animation/clip.js';
import {buildRibbon} from '../geometry.js';
import {star} from './generators/star.js';
import {tetrahedron} from './generators/tetrahedron.js';
import {cube} from './generators/cube.js';
import {sphere} from './generators/sphere.js';
import {octahedron} from './generators/octahedron.js';
import {torus} from './generators/torus.js';
import {torusKnot} from './generators/torus-knot.js';
import {mobius} from './generators/mobius.js';
import {helix} from './generators/helix.js';
import {rings} from './generators/rings.js';
import {liquid,gyroid} from './generators/implicit.js';
import {inflated} from './generators/inflated.js';
import {shell} from './generators/shell.js';
import {origami,origamiIds} from './generators/origami.js';
import {applyModifiers} from './modifiers.js';
import {GEOMETRIES,inflationConflict} from './descriptors.js';
const generators={star,tetrahedron,cube,sphere,octahedron,torus,'torus-knot':torusKnot,mobius,helix,liquid,gyroid,inflated,shell};
export function generateGeometry(generator,modifiers=[],extent){
 const {type,params:p,resolution:r}=generator;let parts=[];
 if(inflationConflict(type)&&modifiers.some(m=>m.enabled&&m.type==='inflate'))throw new Error('Inflate is incompatible. '+inflationConflict(type));
 if(type==='ribbon'&&!modifiers.some(m=>m.enabled))return [{id:'ribbon',geometry:buildRibbon({...p,...r})}];
 try{
  parts=type==='ribbon'?[{id:'ribbon',geometry:buildRibbon({...p,...r})}]:type==='rings'?rings(p,r):type==='origami'?origami(p,r):[{id:type,geometry:generators[type](p,r)}];
  let vertices=0,triangles=0;
  for(const part of parts){const g=part.geometry;vertices+=g.attributes.position.count;triangles+=(g.index?.count??g.attributes.position.count)/3;g.name=part.id;g.userData.partId=part.id;g.userData.generator=`${type}@1`;}
  if(vertices>120000||triangles>120000)throw new Error('Geometry exceeds the 120,000 vertex/triangle budget');
  if(modifiers.some(m=>m.enabled))applyModifiers(parts,modifiers,extent);
  else for(const {geometry:g} of parts)g.computeBoundingSphere();
  for(const {geometry:g} of parts)for(const value of g.attributes.position.array)if(!Number.isFinite(value))throw new Error('Geometry contains a non-finite position');
  return parts;
 }catch(error){for(const {geometry} of parts)geometry.dispose();throw error;}
}
export function geometryCapabilities(generator){const d=GEOMETRIES[generator.type];return {...(d?.capabilities??{topology:'closed-orientable',uv:true,hardEdges:false,export:'cpu-mesh'}),generator:`${generator.type}@${generator.version}`,parts:generator.type==='origami'?origamiIds(generator.params):generator.type==='rings'?Array.from({length:generator.params.count},(_,i)=>`ring-${String(i).padStart(3,'0')}`):[generator.type],topologySignature:JSON.stringify([generator.type,generator.version,Object.entries(generator.resolution).sort(),...Object.entries(d?.params??{}).filter(([,v])=>v.topology).map(([key])=>[key,generator.params[key]])]),morph:d?.capabilities.implicit?'none':vertexFamilies.includes(generator.type)?'verified-grid-v1':'parameters-only'};}
