import {MeshPhysicalMaterial,MeshStandardMaterial,MeshBasicMaterial,MeshNormalMaterial,FrontSide,DoubleSide,Color,DataTexture,RGBAFormat,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter} from 'three';
import {createPearlMaterial} from '../studio.js';
import {legacySettings} from '../configuration/legacy.js';
import {openSurface} from '../geometry/descriptors.js';
import {createFinishMaps} from './finishes.js';
import {createCopper} from './copper.js';
import {createHolographic} from './holographic.js';
const clamp=x=>Math.max(0,Math.min(1,x));
function opticalFilm(){const w=256,h=128,data=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x/w*2*Math.PI,v=y/h*2*Math.PI,n=Math.round((.5+.27*Math.sin(u*2+.7*Math.sin(v))+.18*Math.cos(v*3-u))*255),i=(y*w+x)*4;data[i]=data[i+1]=data[i+2]=n;data[i+3]=255;}const t=new DataTexture(data,w,h,RGBAFormat);t.name='optical-film-v1';t.wrapS=t.wrapT=RepeatWrapping;t.magFilter=LinearFilter;t.minFilter=LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;}

function createPhysical(type){
 const material=new MeshPhysicalMaterial();
 const film=['titanium','pearlescent'].includes(type)?opticalFilm():null;
 material.iridescenceThicknessMap=film;
 const optics=type==='copper'?createCopper(material):type==='holographic'?createHolographic(material):null;
 return {material,optics,dispose(){optics?.dispose?.();film?.dispose();material.dispose();}};
}

/** Owns the base material, optical maps, one finish and lazily-created diagnostic overrides. */
export function createAppearance(document){
 let holder,type,finishKey='',maps,disposed=false,textureBuilds=0,lastKey='',currentMaterial;const modes={};
 function update(d){
  if(disposed)throw new Error('Appearance disposed');
  const side=openSurface(d.sculpture.generator.type)?DoubleSide:FrontSide;
  const signature=JSON.stringify([d.sculpture.material,d.sculpture.finish,d.render.mode,side]);if(signature===lastKey)return currentMaterial;lastKey=signature;const m=d.sculpture.material,f=d.sculpture.finish,p=m.params;
  if(type!==m.type){holder?.dispose();type=m.type;holder=type==='legacy-film'?createPearlMaterial():createPhysical(type);}
  const base=holder.material;
  if(type==='legacy-film'){holder.update(legacySettings(d));base.anisotropy=0;base.anisotropyRotation=0;}
  else{
   // Reset optional features when parameters/types change; no hidden material state enters the document.
   Object.assign(base,{metalness:0,roughness:.5,clearcoat:0,clearcoatRoughness:.1,specularIntensity:1,iridescence:0,iridescenceIOR:1.3,iridescenceThicknessMinimum:100,iridescenceThicknessMaximum:400,transmission:0,thickness:0,ior:1.5,attenuationDistance:Infinity,anisotropy:0,anisotropyRotation:0,emissiveIntensity:0});
   base.color.set(p.color);base.emissive.set(p.emissive??'#000000');base.attenuationColor.set(p.attenuationColor??'#ffffff');
   for(const [key,value] of Object.entries(p))if(key in base&&!['color','emissive','attenuationColor'].includes(key))base[key]=value;
   if(p.filmMin!==undefined){base.iridescenceThicknessMinimum=p.filmMin;base.iridescenceThicknessMaximum=p.filmMax;}
  }
  const key=JSON.stringify([f.type,f.params.seed,f.params.density,f.params.length,f.params.intensity===0]);if(key!==finishKey){const next=createFinishMaps(f);maps?.dispose();maps=next;finishKey=key;textureBuilds++;}
  for(const t of [maps.normal,maps.roughness])if(t){t.repeat.set(f.params.scale,f.params.scale);t.rotation=f.params.orientation??0;}
  const before=!!base.normalMap;base.normalMap=maps.normal;base.roughnessMap=maps.roughness;base.normalScale.setScalar(f.params.intensity??0);
  if(f.type==='polished')base.roughness=clamp(base.roughness+f.params.roughnessAdjustment);
  else if(f.params.intensity>0){base.roughness=clamp(base.roughness+f.params.intensity*(f.type==='sandblasted'?.4:.17));if(f.type==='brushed'){base.anisotropy=Math.max(base.anisotropy,f.params.intensity*.85);base.anisotropyRotation=f.params.orientation;}}
  holder.optics?.update(p,maps.roughness);
  if(base.side!==side||before!==!!base.normalMap)base.needsUpdate=true;base.side=side;
  const mode=d.render.mode;if(mode==='lit')return currentMaterial=base;
  if(!modes[mode])modes[mode]=mode==='clay'?new MeshStandardMaterial({color:new Color('#b9b4aa'),roughness:.75}):mode==='wireframe'?new MeshBasicMaterial({color:'#b9d8d0',wireframe:true}):new MeshNormalMaterial();
  if(modes[mode].side!==side){modes[mode].side=side;modes[mode].needsUpdate=true;}return currentMaterial=modes[mode];
 }
 update(document);
 return {update,get base(){return holder.material;},get diagnostics(){return {textureBuilds,finishTextureBytes:maps?.bytes??0,copperBuilds:holder.optics?.builds??0,copperBytes:holder.optics?.bytes??0};},dispose(){if(disposed)return;disposed=true;holder?.dispose();maps?.dispose();for(const m of Object.values(modes))m.dispose();}};
}
