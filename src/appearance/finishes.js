import {DataTexture,RGBAFormat,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter} from 'three';
import {lattice} from '../geometry/noise.js';
export const FINISH_TEXTURE_SIZE=256;
const fract=x=>x-Math.floor(x),clamp=x=>Math.max(0,Math.min(1,x));
// Periodic height fields; pixel centres and wrapped derivatives avoid a texture-edge crease.
export function finishPixels(type,seed=1,{density=24,length=.35}={}){
 const size=FINISH_TEXTURE_SIZE,heights=new Float32Array(size*size),normal=new Uint8Array(size*size*4),roughness=new Uint8Array(size*size*4);
 const random=(x,y,k=0)=>(lattice(x,y,k,seed)+1)/2;
 const cells=7;
 // The scratch profile separates into X and Y terms. Preserve double precision
 // and the original accumulation order, evaluating each axis once per texel row.
 const profiles=[];
 if(type==='scratched')for(let k=0;k<density;k++){
  const x=new Float64Array(size),y=new Float64Array(size);
  const cx=random(k,0),cy=random(k,1);
  for(let i=0;i<size;i++){
   const u=(i+.5)/size,dx=Math.abs(fract(u-cx+.5)-.5),dy=Math.abs(fract(u-cy+.5)-.5);
   x[i]=.35*Math.exp(-dx*dx/.000025);
   y[i]=Math.max(0,1-dy/(length/2));
  }
  profiles.push({x,y});
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size,v=(y+.5)/size;let h=0;
  if(type==='brushed'){h=.5+.2*Math.sin(u*2*Math.PI*47+random(0,0)*6)+.13*Math.sin(u*2*Math.PI*83)+.06*Math.sin((u*97+v*2)*Math.PI*2);}
  else if(type==='hammered'){
   const gx=u*cells,gy=v*cells;let distance=2;
   for(let iy=-1;iy<=1;iy++)for(let ix=-1;ix<=1;ix++){const cx=Math.floor(gx)+ix,cy=Math.floor(gy)+iy,wx=(cx+cells)%cells,wy=(cy+cells)%cells;distance=Math.min(distance,Math.hypot(gx-cx-.2-.6*random(wx,wy),gy-cy-.2-.6*random(wx,wy,1)));}
   h=.5-.35*Math.cos(Math.min(1,distance)*Math.PI);
  }else if(type==='scratched'){
   h=.6;
   for(const line of profiles)h-=line.x[x]*line.y[y];
  }else if(type==='sandblasted')h=.5+.3*lattice(x,y,0,seed);
  else if(type==='ribbed')h=.5+.4*Math.cos(u*Math.PI*2*8+random(0,0)*Math.PI*2);
  else throw new Error('Unknown mapped finish');
  heights[y*size+x]=clamp(h);
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const at=(dx,dy)=>heights[((y+dy+size)%size)*size+(x+dx+size)%size];
  const dx=(at(1,0)-at(-1,0))*2,dy=(at(0,1)-at(0,-1))*2,length=Math.hypot(dx,dy,1),j=(y*size+x)*4;
  normal[j]=Math.round((-dx/length*.5+.5)*255);normal[j+1]=Math.round((-dy/length*.5+.5)*255);normal[j+2]=Math.round((1/length*.5+.5)*255);normal[j+3]=255;
  const rough=Math.round((.6+.4*at(0,0))*255);roughness[j]=roughness[j+1]=roughness[j+2]=rough;roughness[j+3]=255;
 }
 return {normal,roughness,size};
}
export function createFinishMaps(finish){
 if(finish.type==='polished'||finish.params.intensity===0)return {normal:null,roughness:null,bytes:0,dispose(){}};
 const p=finish.params,pixels=finishPixels(finish.type,p.seed,p),textures=[];
 const texture=(data,name)=>{const t=new DataTexture(data,pixels.size,pixels.size,RGBAFormat);t.name=`${finish.type}-v1-${name}`;t.wrapS=t.wrapT=RepeatWrapping;t.magFilter=LinearFilter;t.minFilter=LinearMipmapLinearFilter;t.generateMipmaps=true;t.repeat.set(p.scale,p.scale);t.rotation=p.orientation??0;t.center.set(.5,.5);t.needsUpdate=true;textures.push(t);return t;};
 return {normal:texture(pixels.normal,'normal'),roughness:texture(pixels.roughness,'roughness'),bytes:pixels.normal.byteLength+pixels.roughness.byteLength,dispose(){for(const t of textures)t.dispose();}};
}
