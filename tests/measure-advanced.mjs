// Reference host observations, never a wall-clock correctness gate.
import {createHash} from 'node:crypto';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectGeometry,addModifier} from '../src/configuration/geometry.js';
import {advancedFamilies} from '../src/geometry/descriptors.js';
import {applyModifiers} from '../src/geometry/modifiers.js';
import {generateGeometry} from '../src/geometry/generate.js';
import {createSculpture} from '../src/runtime/sculpture.js';
import {preset} from '../src/animation/author.js';
import {exhibit} from '../demo/exhibits.js';

function timing(f,n=15){
 const ms=[];
 for(let i=0;i<n+4;i++){
  const start=performance.now();f(i);const elapsed=performance.now()-start;
  if(i>=4)ms.push(elapsed);
 }
 ms.sort((a,b)=>a-b);
 return {median:ms[Math.floor(n/2)],max:ms.at(-1)};
}
const data={node:process.version,sampleMs:{},stacks:{},ribbon:{}};
for(const [type,item] of Object.entries(advancedFamilies)){
 const study=exhibit(type+'-1'),doc=selectGeometry(createDefaultConfiguration(),type);
 const mod=preset(doc,'twist');
 data.sampleMs[type]={};
 for(const [key,d] of [['study',study],['modifier',mod]]){
  const s=createSculpture(d);
  data.sampleMs[type][key]=timing(i=>s.evaluate(i*.13));
  s.dispose();
 }
 mod.sculpture.modifiers[0].params.angle=.35;
 data.stacks[type]={};
 for(const [level,resolution] of Object.entries(item.quality)){
  const generator={...doc.sculpture.generator,resolution};
  data.stacks[type][level]=timing(()=>{
   const parts=generateGeometry(generator,mod.sculpture.modifiers);
   for(const p of parts)p.geometry.dispose();
  },9);
 }
}
for(const count of [2,8]){
 let d=createDefaultConfiguration();
 for(let i=0;i<count;i++){d=addModifier(d,i%2?'bend':'twist');d.sculpture.modifiers[i].params.angle=.2;}
 const parts=Array.from({length:13},()=>generateGeometry(d.sculpture.generator));
 const ms=timing(i=>applyModifiers(parts[i],d.sculpture.modifiers),9);
 const {position,normal}=parts[0][0].geometry.attributes;
 const digest=createHash('sha256').update(position.array).update(normal.array).digest('hex');
 data.ribbon[count]={...ms,digest};
 for(const group of parts)group[0].geometry.dispose();
}
console.log(JSON.stringify(data,null,2));
