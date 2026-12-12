// Informational same-device measurement; timing is deliberately not a brittle CI threshold.
import {performance} from 'node:perf_hooks';
import {GEOMETRIES} from '../src/geometry/descriptors.js';
import {generateGeometry} from '../src/geometry/generate.js';
import {applyModifiers} from '../src/geometry/modifiers.js';
import {selectGeometry,addModifier} from '../src/configuration/geometry.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)],results={};
for(const type of ['ribbon',...Object.keys(GEOMETRIES)]){
 let doc=type==='ribbon'?createDefaultConfiguration():selectGeometry(createDefaultConfiguration(),type);doc=addModifier(addModifier(doc,'twist'),'bend');doc.sculpture.modifiers[0].params.angle=.8;doc.sculpture.modifiers[1].params.angle=.4;
 const base=[],stack=[];for(let i=0;i<9;i++){let t=performance.now();const parts=generateGeometry(doc.sculpture.generator);const baseMs=performance.now()-t;t=performance.now();applyModifiers(parts,doc.sculpture.modifiers);if(i>=3){base.push(baseMs);stack.push(performance.now()-t);}for(const p of parts)p.geometry.dispose();}
 results[type]={baseMedianMs:median(base),twoModifierMedianMs:median(stack)};
}
let doc=createDefaultConfiguration();for(let i=0;i<8;i++){doc=addModifier(doc,'twist');doc.sculpture.modifiers[i].params.angle=.2;}const start=performance.now(),parts=generateGeometry(doc.sculpture.generator,doc.sculpture.modifiers);results.eightModifierRibbonMs=performance.now()-start;for(const p of parts)p.geometry.dispose();console.log(JSON.stringify(results,null,2));
