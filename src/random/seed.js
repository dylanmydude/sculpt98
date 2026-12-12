import {GEOMETRIES,MODIFIERS,gcd} from '../geometry/descriptors.js';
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
  if(!['geometry','modifiers','appearance','complete'].includes(scope))throw new Error('Unknown randomisation scope.');
  const next=cloneConfiguration(document);next.random.seed=validateSeed(seed);
  const patch={};
  for(const [domain,keys] of [['geometry',GEOMETRY],['appearance',APPEARANCE]]){
    if(scope!==domain&&scope!=='complete')continue;
    if(domain==='geometry'&&next.sculpture.generator.type!=='ribbon')continue;
    for(const key of keys){const [,,min,max,step]=controls.get(key),sample=seedStream(seed,domain,key)();patch[key]=Number(Math.min(max,min+Math.floor(sample*(Math.floor((max-min)/step+1e-8)+1))*step).toFixed(6));}
    if(domain==='geometry'){const types=['aperture','petal','orbit'];next.sculpture.generator.params.variation=types[Math.floor(seedStream(seed,domain,'variation')()*types.length)];}
    else {const lo=Math.min(patch.filmMin,patch.filmMax),hi=Math.max(patch.filmMin,patch.filmMax);patch.filmMin=lo;patch.filmMax=hi;patch.baseTint='#'+Math.floor(seedStream(seed,domain,'baseTint')()*0x1000000).toString(16).padStart(6,'0');}
  }
  const sampleParams=(descriptors,scope,prefix)=>Object.fromEntries(Object.entries(descriptors).map(([key,d])=>{const sample=seedStream(seed,scope,prefix+key)();return [key,d.enum?d.enum[Math.floor(sample*d.enum.length)]:Number(Math.min(d.max,d.min+Math.floor(sample*(Math.floor((d.max-d.min)/d.step+1e-8)+1))*d.step).toFixed(6))];}));
  if(['geometry','complete'].includes(scope)&&next.sculpture.generator.type!=='ribbon'){
    const g=next.sculpture.generator;g.params=sampleParams(GEOMETRIES[g.type].params,'geometry',g.type+'@1:');
    if(g.type==='torus-knot'){const choices=Array.from({length:7},(_,i)=>i+3).filter(q=>gcd(g.params.p,q)===1);g.params.q=choices[Math.floor(seedStream(seed,'geometry',g.type+'@1:q-coprime')()*choices.length)];}
  }
  if(['modifiers','complete'].includes(scope))for(const m of next.sculpture.modifiers)m.params=sampleParams(MODIFIERS[m.type].params,'modifier:'+m.id,m.type+'@1:');
  patchLegacySettings(next,patch);validateConfiguration(next);return next;
}
