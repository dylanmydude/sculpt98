import {CanvasTexture,Source} from 'three';
// Shared export bake bridge: lossless RGBA copy for r187 metal/roughness packing.
export function bakeMaterial(source){
 const material=source.clone(),textures=new Map();
 for(const [key,t] of Object.entries(source))if(t?.isDataTexture){
  // Preserve packed metal/roughness texture identity. r187 otherwise splits
  // and recombines the channels in a second canvas, losing the shared map.
  if(!textures.has(t)){
   const canvas=document.createElement('canvas');
   canvas.width=t.image.width;canvas.height=t.image.height;
   canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(t.image.data),canvas.width,canvas.height),0,0);
   const texture=new CanvasTexture(canvas);
   texture.copy(t);texture.source=new Source(canvas);texture.updateMatrix();
   const matrix=texture.matrix.elements;
   texture.offset.set(matrix[6],matrix[7]);texture.center.set(0,0);texture.updateMatrix();texture.needsUpdate=true;
   textures.set(t,texture);
  }
  material[key]=textures.get(t);
 }
 if(material.emissive?.getHex()===0)material.emissiveIntensity=1;
 return {material,dispose(){material.dispose();for(const t of textures.values())t.dispose();}};
}
