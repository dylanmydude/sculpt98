import {performance} from 'node:perf_hooks';
import {createSculpture} from '../src/runtime/sculpture.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectMaterial,selectFinish} from '../src/configuration/appearance.js';
import {FINISHES} from '../src/appearance/descriptors.js';
import {finishPixels} from '../src/appearance/finishes.js';
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)],report={};
for(const type of Object.keys(FINISHES).filter(t=>t!=='polished')){const times=[];for(let i=0;i<9;i++){const start=performance.now();finishPixels(type,42);if(i>=3)times.push(performance.now()-start);}report[type]={generationMedianMs:median(times),rgbaBytes:524288,mipEstimateBytes:699051};}
let d=selectFinish(selectMaterial(createDefaultConfiguration(),'gold'),'brushed');const runtime=createSculpture(d),times=[];for(let i=0;i<30;i++){d.sculpture.material.params.roughness=.1+(i%10)*.02;const t=performance.now();runtime.update(d);if(i>=6)times.push(performance.now()-t);}report.uniformUpdates={medianMs:median(times),...runtime.diagnostics};runtime.dispose();console.log(JSON.stringify(report,null,2));
