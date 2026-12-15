// Release probe only. No production asset is rewritten.
import {createRenderSession} from '../src/runtime/renderer.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {bakeMaterial} from '../src/exports/bake.js';
import {createSculpture} from '../src/runtime/sculpture.js';

const results=document.getElementById('results'),report={assets:[]},width=256;
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const load=new GLTFLoader();
function measure(s,object){
 const gl=s.renderer.getContext(),pixels=new Uint8Array(width*width*4);
 s.scene.add(object);s.draw();gl.readPixels(0,0,width,width,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
 s.scene.remove(object);return pixels;
}
function difference(a,b){
 let peak=0,sum=0,changed=0;
 for(let i=0;i<a.length;i+=4){
   let p=0;
   for(let j=0;j<3;j++){
     const d=Math.abs(a[i+j]-b[i+j]);p=Math.max(p,d);sum+=d;
   }
   peak=Math.max(peak,p);if(p>8)changed++;
 }
 return {peak,mean:sum/(width*width*3),pixelsOver8:changed};
}
function dispose(asset){
 const materials=new Set(),maps=new Set();
 asset.scene.traverse(m=>{if(m.isMesh){m.geometry.dispose();materials.add(m.material);}});
 for(const material of materials){
   for(const t of Object.values(material))if(t?.isTexture)maps.add(t);
   material.dispose();
 }
 for(const t of maps)t.dispose();
}
try{
 for(const key of ['physical','rings','turntable','m6-mixed','m6-rings','m7-liquid','m7-gyroid','m7-inflated','m7-shell','m7-origami']){
   const base='http://127.0.0.1:3024/'+key+'-glb/';
   const d=await (await fetch(base+'configuration.json')).json();
   const {options}=await (await fetch(base+'fidelity.json')).json();
   const session=createRenderSession({canvas:document.createElement('canvas'),configuration:d});
   session.resize(width,width,1);session.sculpture.object.visible=false;
   const source=createSculpture(d);source.evaluate(options.time);
   const baked=bakeMaterial(source.baseMaterial);
   const object=source.object.clone();
   const row={key,primitives:0,degenerate:0,morph:!!d.sculpture.morph,views:[]};
   object.traverse(m=>{if(m.isMesh){m.material=baked.material;row.primitives++;}});
   const original=await new GLTFExporter().parseAsync(object,{binary:true});
   object.traverse(m=>{
     if(!m.isMesh)return;
     const g=m.geometry;
     g.computeTangents();
     const {normal:n,tangent:t}=g.attributes;
     for(let i=0;i<t.count;i++){
       const x=t.getX(i),y=t.getY(i),z=t.getZ(i);
       if(!(Math.abs(Math.hypot(x,y,z)-1)<1e-4&&Math.abs(x*n.getX(i)+y*n.getY(i)+z*n.getZ(i))<1e-4&&Math.abs(t.getW(i))===1))row.degenerate++;
     }
   });
   const candidate=await new GLTFExporter().parseAsync(object,{binary:true});
   const a=await load.parseAsync(original,''),b=await load.parseAsync(candidate,'');
   const meshes=s=>{const parts=[];s.scene.traverse(m=>{if(m.isMesh)parts.push(m);});return parts;};
   const prior=meshes(a),updated=meshes(b);
   for(let i=0;i<prior.length;i++){
     const g=prior[i].geometry,h=updated[i].geometry;
     for(const field of ['position','normal','uv','index']){
       const arr=m=>field==='index'?m.index.array:m.attributes[field].array;
       assert(arr(g).every((v,k)=>v===arr(h)[k]),key+' '+field+' drift');
     }
     assert(h.attributes.tangent&&updated[i].material.normalMap,'Missing candidate attributes');
   }
   for(const angle of [0,.8]){
     a.scene.rotation.y=b.scene.rotation.y=angle;
     if(row.morph)for(const m of [...prior,...updated])m.morphTargetInfluences[0]=angle;
     row.views.push(difference(measure(session,a.scene),measure(session,b.scene)));
   }
   report.assets.push(row);results.textContent=JSON.stringify(report,null,2);
   dispose(a);dispose(b);baked.dispose();source.dispose();session.dispose();
 }
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}
results.textContent=JSON.stringify(report,null,2);
