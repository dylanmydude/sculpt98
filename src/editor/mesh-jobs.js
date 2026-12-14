import {BufferAttribute,BufferGeometry} from 'three';

function unpack(parts){
 return parts.map(({id,attributes,index,userData})=>{
  const g=new BufferGeometry();
  // Three checks instanceof in its own realm. A worker created by an embedded
  // editor can deliver views from a different Window. Rewrap without copying.
  for(const [key,a] of Object.entries(attributes)){
   const {buffer,byteOffset,length}=a.array;
   g.setAttribute(key,new BufferAttribute(new Float32Array(buffer,byteOffset,length),a.size));
  }
  if(index){
   const Type=index.BYTES_PER_ELEMENT===2?Uint16Array:Uint32Array;
   g.setIndex(new BufferAttribute(new Type(index.buffer,index.byteOffset,index.length),1));
  }
  g.userData=userData;g.name=id;g.computeBoundingSphere();
  return {id,geometry:g};
 });
}
function expensive({generator:g,modifiers}){
 const r=g.resolution;
 return (g.type==='gyroid'&&r.grid>32)||
  (modifiers.some(m=>m.enabled)&&(
   (g.type==='gyroid'&&r.grid>=30)||(g.type==='shell'&&r.segments*r.section>=12000)
  ));
}

// One running job, one replaceable request. Never install a result until the
// current immutable document matches its full geometry key at draw time.
export function meshJobs(Worker,draw){
 let worker,active,wanted,ready,unavailable=!Worker;
 const counts={started:0,discarded:0,cancelled:0,installed:0};
 function stop(){
  if(active)counts.cancelled++;
  worker?.terminate();worker=active=wanted=ready=null;
 }
 function failed(){stop();unavailable=true;draw();}
 function send(){
  try{
   if(!worker){
    const instance=new Worker(new URL('../../assets/mesh-worker.js',import.meta.url));
    worker=instance;
    worker.onerror=e=>{e.preventDefault();if(instance===worker)failed();};
    worker.onmessage=({data})=>{
     if(instance!==worker)return;
     const key=active;active=null;
     if(wanted?.key!==key){counts.discarded++;if(wanted)send();return;}
     ready={key,data};wanted=null;draw();
    };
   }
   active=wanted.key;counts.started++;
   worker.postMessage({generator:wanted.generator,modifiers:wanted.modifiers});
  }catch{failed();}
 }
 return {
  // undefined means synchronous evaluation, null means still building.
  prepare(s,previous,force){
   if(unavailable)return;
   if(force||!expensive(s)){if(active||ready)stop();return;}
   const key=JSON.stringify([s.generator,s.modifiers]);
   if(key===JSON.stringify([previous.generator,previous.modifiers])){if(active||ready)stop();return;}
   if(ready?.key===key){
    const data=ready.data;ready=null;
    return ()=>{counts.installed++;return unpack(data);};
   }
   ready=null;wanted={key,generator:s.generator,modifiers:s.modifiers};
   if(!active)send();
   if(!unavailable)return null;
  },
  get diagnostics(){return {...counts,pending:!!active,unavailable};},
  dispose:stop
 };
}
