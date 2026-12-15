import {seedStream} from './seed.js';

// Keep the M2 streams frozen. A field's choices only depend on its stable v1 path.
export const recipe='studio-v1';
export function samples(seed,domain){
  const stream=id=>seedStream(seed,recipe,domain+'/'+id);
  const unit=id=>stream(id)();
  const pick=(id,values)=>values[Math.floor(unit(id)*values.length)];
  const between=(id,min,max)=>min+unit(id)*(max-min);
  function centred(id,min,max){
    const random=stream(id);
    return min+(random()+random())*.5*(max-min);
  }
  return {unit,pick,between,centred};
}

// Numeric settings use the same ticks as the editor. Preset neighbours cluster
// around their authored value. A supplied interval replaces that distribution.
export function vary(fields,base,ranges,r){
  const result={...base};
  for(const [key,field] of Object.entries(fields)){
    if(field.format==='color'||field.enum)continue;
    const {min,max,step}=field;
    if(key==='seed'){result[key]=Math.floor(r.unit(key)*0x100000000);continue;}
    const width=(max-min)*.16;
    const [low,high]=ranges[key]??[base[key]-width,base[key]+width];
    const value=r.centred(key,Math.max(min,low),Math.min(max,high));
    const tick=min+Math.round((value-min)/step)*step;
    result[key]=Math.min(max,Math.max(min,Number(tick.toFixed(6))));
  }
  return result;
}
