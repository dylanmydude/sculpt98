import {DataTexture,RGBAFormat,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace} from 'three';
import {lattice} from '../geometry/noise.js';
import {FINISH_TEXTURE_SIZE as size} from './finishes.js';

const mix=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>t*t*(3-2*t);
const byte=t=>Math.round(255*clamp(t));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));

// Integer frequencies keep the five octaves periodic. Cache the lattice rather
// than hashing four corners of each cell for every pixel on every octave.
function corrosion(scale,seed){
 const field=new Float32Array(size*size);
 for(let octave=0,cells=scale,gain=.54;octave<5;octave++,cells*=2,gain*=.64){
  const grid=new Float32Array(cells*cells);
  for(let i=0;i<grid.length;i++)grid[i]=lattice(i%cells,Math.floor(i/cells),octave,seed);
  for(let y=0;y<size;y++){
   const v=(y+.5)*cells/size,row=Math.floor(v),a=row*cells,b=((row+1)%cells)*cells,fy=smooth(v-row);
   for(let x=0;x<size;x++){
    const u=(x+.5)*cells/size,left=Math.floor(u),right=(left+1)%cells,fx=smooth(u-left);
    const lo=mix(grid[a+left],grid[a+right],fx),hi=mix(grid[b+left],grid[b+right],fx);
    field[y*size+x]+=gain*mix(lo,hi,fy);
   }
  }
 }
 // Rank the field so that the coverage slider means roughly the same area
 // even for low-frequency masks with a strong seed-dependent bias.
 const bins=new Uint32Array(1024);
 for(let i=0;i<field.length;i++){
  const grain=lattice(i%size,Math.floor(i/size),9,seed);
  const bin=Math.floor(512+300*(field[i]+.15*grain));
  field[i]=bin;bins[bin]++;
 }
 let count=0;
 for(let i=0;i<bins.length;i++){
  const n=bins[i];bins[i]=count+Math.floor(n/2);count+=n;
 }
 for(let i=0;i<field.length;i++)field[i]=bins[field[i]]/field.length;
 return field;
}

// A glTF metallicRoughnessTexture has only one transform. Bring finish G
// into patina UV space; retain the independent, full-resolution normal map.
function finishSampler(texture){
 if(!texture)return ()=>1;
 texture.updateMatrix();
 const [a,b,,c,d,,tx,ty]=texture.matrix.elements;
 let width=size,data=texture.image.data;
 // Prefilter repeated micro-detail to avoid aliasing at large repeat scales.
 for(let repeat=texture.repeat.x;repeat>=2;repeat/=2){
  const half=width/2,mip=new Uint8Array(half*half*4);
  for(let y=0;y<half;y++)for(let x=0;x<half;x++){
   const i=(2*y*width+2*x)*4+1,j=i+width*4;
   mip[(y*half+x)*4+1]=Math.round((data[i]+data[i+4]+data[j]+data[j+4])/4);
  }
  width=half;data=mip;
 }
 const pixel=(x,y)=>data[((y&(width-1))*width+(x&(width-1)))*4+1];
 return (u,v)=>{
  const x=(a*u+c*v+tx)*width-.5,y=(b*u+d*v+ty)*width-.5,ix=Math.floor(x),iy=Math.floor(y);
  return mix(mix(pixel(ix,iy),pixel(ix+1,iy),x-ix),mix(pixel(ix,iy+1),pixel(ix+1,iy+1),x-ix),y-iy)/255;
 };
}

function copperMap(name){
 const texture=new DataTexture(new Uint8Array(size*size*4),size,size,RGBAFormat);
 texture.name='copper-v1-'+name;texture.wrapS=texture.wrapT=RepeatWrapping;
 texture.magFilter=LinearFilter;texture.minFilter=LinearMipmapLinearFilter;texture.generateMipmaps=true;
 return texture;
}

export function createCopper(material){
 const colour=copperMap('colour'),packed=copperMap('metal-roughness');
 colour.colorSpace=SRGBColorSpace;
 material.map=colour;material.metalnessMap=packed;
 const albedo=colour.image.data,mr=packed.image.data;
 let field,fieldKey,paintKey,builds=0;
 function update(p,finish){
  material.color.set(0xffffff);material.roughnessMap=packed;
  const key=[p.corrosionScale,p.seed].join(',');
  const pattern=[key,p.color,p.patinaColor,p.coverage,p.variation,p.copperRoughness,p.patinaRoughness,p.patinaMetalness,
   finish?.uuid,finish?.repeat.x,finish?.rotation].join(',');
  if(pattern===paintKey)return;
  if(key!==fieldKey){field=corrosion(p.corrosionScale,p.seed);fieldKey=key;}
  const copper=rgb(p.color),oxide=rgb(p.patinaColor),sample=finishSampler(finish);
  for(let i=0;i<field.length;i++){
   const grain=lattice(i%size,Math.floor(i/size),9,p.seed);
   const level=2*field[i]-1;
   // Pure endpoints and a narrow dark oxidation front between the layers.
   const transition=.12*(1-.65*p.variation);
   const mask=smooth(clamp((p.coverage*(1+transition)+field[i]-1)/transition));
   const blend=mix(p.coverage,mask,p.variation),edge=4*mask*(1-mask);
   const tint=1+p.variation*(.25*level+.13*grain-.49*edge);
   const j=i*4;
   for(let k=0;k<3;k++)albedo[j+k]=byte(mix(copper[k],oxide[k],blend)*tint/255);
   const rough=mix(p.copperRoughness,p.patinaRoughness,blend)*(1+.16*p.variation*grain);
   mr[j]=255;
   mr[j+1]=byte(rough*sample((i%size+.5)/size,(Math.floor(i/size)+.5)/size));
   mr[j+2]=byte(mix(1,p.patinaMetalness,blend)*(1-.24*edge*p.variation));
   albedo[j+3]=mr[j+3]=255;
  }
  colour.needsUpdate=packed.needsUpdate=true;builds++;paintKey=pattern;
 }
 return {update,get builds(){return builds;},get bytes(){return albedo.byteLength+mr.byteLength+field.byteLength;},
  dispose(){colour.dispose();packed.dispose();}};
}
