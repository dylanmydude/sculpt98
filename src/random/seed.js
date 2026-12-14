import {MATERIALS,FINISHES,ENVIRONMENTS} from '../appearance/descriptors.js';
import {GEOMETRIES,MODIFIERS,gcd,openSurface} from '../geometry/descriptors.js';
import {cloneConfiguration,validateConfiguration} from '../configuration/schema.js';
import {CONTROL_GROUPS} from '../settings.js';
import {patchLegacySettings} from '../configuration/legacy.js';

export const RANDOM_ALGORITHM='mulberry32-v1';
export function validateSeed(seed){if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new Error('Seed must be an integer from 0 to 4294967295.');return seed;}
export function fnv1a(text){let hash=2166136261;for(const byte of new TextEncoder().encode(text))hash=Math.imul(hash^byte,16777619)>>>0;return hash;}
export function mulberry32(seed){let state=validateSeed(seed);return ()=>{state=(state+0x6D2B79F5)>>>0;let t=Math.imul(state^(state>>>15),state|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
export function seedStream(seed,scope,stableItemId){return mulberry32(fnv1a(`${RANDOM_ALGORITHM}:${validateSeed(seed)}:${scope}:${stableItemId}`));}
// Frozen v1 parameter IDs each get their own first sample. Reordering/adding controls cannot perturb other values.
const GEOMETRY=['pinch','bulge','roundness','thickness','width','twist','fold','bias','spread'];
const APPEARANCE=['iridescence','filmIOR','filmMin','filmMax','saturation','contrast','tintMix','roughness','clearcoat','specular','rim','environment','environmentRotation','bloom','bloomThreshold'];
const controls=new Map(Object.values(CONTROL_GROUPS).flat().map(row=>[row[0],row]));
export function randomizeConfiguration(document,scope,seed=document.random.seed){
  if(!['geometry','modifiers','material','finish','lighting','appearance','complete'].includes(scope))throw new Error('Unknown randomisation scope.');
  const next=cloneConfiguration(document);next.random.seed=validateSeed(seed);
  if(next.schemaVersion<'1.2.0'&&['material','finish','lighting'].includes(scope))next.schemaVersion=next.runtimeVersion='1.2.0';
  const patch={};
  for(const [domain,keys] of [['geometry',GEOMETRY],['appearance',APPEARANCE]]){
    if(scope!==domain&&scope!=='complete')continue;
    if(domain==='geometry'&&next.sculpture.generator.type!=='ribbon')continue;
    if(domain==='appearance'&&next.schemaVersion>='1.2.0')continue;
    for(const key of keys){const [,,min,max,step]=controls.get(key),sample=seedStream(seed,domain,key)();patch[key]=Number(Math.min(max,min+Math.floor(sample*(Math.floor((max-min)/step+1e-8)+1))*step).toFixed(6));}
    if(domain==='geometry'){const types=['aperture','petal','orbit'];next.sculpture.generator.params.variation=types[Math.floor(seedStream(seed,domain,'variation')()*types.length)];}
    else {const lo=Math.min(patch.filmMin,patch.filmMax),hi=Math.max(patch.filmMin,patch.filmMax);patch.filmMin=lo;patch.filmMax=hi;patch.baseTint='#'+Math.floor(seedStream(seed,domain,'baseTint')()*0x1000000).toString(16).padStart(6,'0');}
  }
  const sampleParams=(descriptors,scope,prefix)=>Object.fromEntries(Object.entries(descriptors).map(([key,d])=>{const sample=seedStream(seed,scope,prefix+key)();return [key,d.format==='color'?'#'+Math.floor(sample*0x1000000).toString(16).padStart(6,'0'):d.enum?d.enum[Math.floor(sample*d.enum.length)]:Number(Math.min(d.max,d.min+Math.floor(sample*(Math.floor((d.max-d.min)/d.step+1e-8)+1))*d.step).toFixed(6))];}));
  if(['geometry','complete'].includes(scope)&&next.sculpture.generator.type!=='ribbon'){
    const g=next.sculpture.generator;g.params=sampleParams(GEOMETRIES[g.type].params,'geometry',g.type+'@1:');
    if(g.type==='torus-knot'){const choices=Array.from({length:7},(_,i)=>i+3).filter(q=>gcd(g.params.p,q)===1);g.params.q=choices[Math.floor(seedStream(seed,'geometry',g.type+'@1:q-coprime')()*choices.length)];}
  }
  if(['modifiers','complete'].includes(scope))for(const m of next.sculpture.modifiers)m.params=sampleParams(MODIFIERS[m.type].params,'modifier:'+m.id,m.type+'@1:');
  patchLegacySettings(next,patch);
  if(next.schemaVersion>='1.2.0'){
    const all=['appearance','complete'].includes(scope),m=next.sculpture.material,l=next.lighting;
    if(all||scope==='material'){
      if(m.type==='legacy-film'){for(const key of Object.keys(m.params)){if(key==='baseTint')m.params[key]='#'+Math.floor(seedStream(seed,'appearance',key)()*0x1000000).toString(16).padStart(6,'0');else{const [,,min,max,step]=controls.get(key);m.params[key]=Number(Math.min(max,min+Math.floor(seedStream(seed,'appearance',key)()*(Math.floor((max-min)/step+1e-8)+1))*step).toFixed(6));}}}
      else m.params=sampleParams(MATERIALS[m.type].params,'material',m.type+'@1:');
      if(m.type==='glass'&&openSurface(next.sculpture.generator.type))m.params.transmission=0;
      if(m.params.filmMin!==undefined)[m.params.filmMin,m.params.filmMax]=[Math.min(m.params.filmMin,m.params.filmMax),Math.max(m.params.filmMin,m.params.filmMax)];
    }
    if(all||scope==='finish'){const f=next.sculpture.finish;f.params=sampleParams(FINISHES[f.type].params,'finish',f.type+'@1:');}
    if(all||scope==='lighting'){
      if(l.type==='legacy-studio'){for(const key of Object.keys(l.params)){const [,,min,max,step]=controls.get(key);l.params[key]=Number(Math.min(max,min+Math.floor(seedStream(seed,'appearance',key)()*(Math.floor((max-min)/step+1e-8)+1))*step).toFixed(6));}}
      else l.params=sampleParams(ENVIRONMENTS[l.type].params,'lighting',l.type+'@1:');
    }
  }
  validateConfiguration(next);return next;
}
