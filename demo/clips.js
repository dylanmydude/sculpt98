import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectGeometry} from '../src/configuration/geometry.js';
import {selectMaterial,selectEnvironment,selectFinish} from '../src/configuration/appearance.js';
import {preset,retime,vertexClip,makeTrack,presets} from '../src/animation/author.js';

const examples=[
  ['orbit','torus-knot','titanium','softbox',9],
  ['spin','rings','gold','product',12],
  ['hover','star','ceramic','gallery',5],
  ['pulse','octahedron','pearlescent','rim',4],
  ['twist','ribbon','legacy-film','legacy-studio',8],
  ['bend','helix','aluminium','softbox',6],
  ['sheen','ribbon','titanium','legacy-studio',7],
  ['light','cube','chrome','product',7],
  ['vertex','sphere','gold','softbox',6],
  ['parameter','torus','pearlescent','legacy-studio',5]
];
export const studies=examples.map(([id,family,material,studio,duration])=>({
  id,family,material,studio,duration,label:presets[id]??(id==='vertex'?'Vertex morph':'Parameter morph')
}));
export function study(id){
  const {family,material,studio,duration,label}=studies.find(s=>s.id===id);
  let d=selectEnvironment(selectMaterial(selectGeometry(createDefaultConfiguration(),family),material),studio);
  if(id==='orbit'||id==='spin')d=selectFinish(d,'brushed');
  if(id==='vertex'){
    const end=structuredClone(d.sculpture.generator);
    Object.assign(end.params,{x:.65,y:1.45,z:.75});
    d=vertexClip(d,end);
  }else if(id==='parameter'){
    d=preset(d,'hover');
    makeTrack(d,'/sculpture/generator/params/tube','smooth',[[0,.16],[5,.57],[10,.16]]);
  }else d=preset(d,id);
  retime(d,duration);
  d.animation.autoplay=true;
  d.metadata.name=label+' / '+family;
  return d;
}
