import {generateGeometry} from '../geometry/generate.js';

// No renderer, timeline or document state crosses the worker boundary.
self.onmessage=({data:{generator,modifiers}})=>{
 const parts=generateGeometry(generator,modifiers);
 try{
  const buffers=[];
  const packed=parts.map(({id,geometry:g})=>{
   const attributes={};
   for(const [key,a] of Object.entries(g.attributes)){
    attributes[key]={array:a.array,size:a.itemSize};buffers.push(a.array.buffer);
   }
   if(g.index)buffers.push(g.index.array.buffer);
   return {id,attributes,index:g.index?.array,userData:g.userData};
  });
  self.postMessage(packed,buffers);
 }finally{for(const p of parts)p.geometry.dispose();}
};
