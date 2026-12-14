import {GEOMETRIES} from '../src/geometry/descriptors.js';
import {MATERIALS} from '../src/appearance/descriptors.js';
import {createDefaultConfiguration,poseQuaternion} from '../src/configuration/legacy.js';
import {selectGeometry} from '../src/configuration/geometry.js';
import {selectBackground,selectEnvironment,selectMaterial,selectFinish} from '../src/configuration/appearance.js';
import {preset,makeTrack} from '../src/animation/author.js';
import {cloneConfiguration} from '../src/configuration/schema.js';

// Five columns on the contact sheet. Each entry is an ordinary portable document.
const rows=[
 ['liquid','holographic',0,'softbox',[.18,-.35,.14]],
 ['inflated','chrome',0,'legacy-studio',[.46,-.54,.32]],
 ['shell','copper',0,'gallery',[-.04,-.45,.45],'hammered'],
 ['gyroid','ceramic',0,'softbox',[-.82,-.65,-.3]],
 ['origami','gold',0,'softbox',[.05,.1,.05],'brushed'],

 ['liquid','chrome',0,'legacy-studio',[.12,-.53,-.26]],
 ['inflated','holographic',1,'legacy-studio',[.88,.68,.32]],
 ['shell','pearlescent',1,'softbox',[.05,.1,.05]],
 ['gyroid','copper',2,'softbox',[-.82,-.65,-.3],'sandblasted'],
 ['origami','holographic',2,'softbox',[.3,.01,-.46]],

 ['liquid','copper',1,'softbox',[.6,-.5,.23],'scratched'],
 ['inflated','gold',1,'product',[.18,.64,-.35]],
 ['shell','holographic',0,'softbox',[-.22,.2,.52]],
 ['gyroid','titanium',0,'legacy-studio',[.8,-.58,0]],
 ['origami','copper',0,'softbox',[-.82,-.65,-.3],'ribbed']
];
export const exhibits=rows.map(([type,material,recipe,light,pose,finish='polished'],i)=>{
 const index=Math.floor(i/5),id=type+'-'+(index+1),name=GEOMETRIES[type].presets[index].name;
 return {type,index,id,name,material,recipe,light,pose,finish,surface:MATERIALS[material].label};
});

export function exhibit(id){
 const item=exhibits.find(e=>e.id===id);
 if(!item)throw new Error('Unknown sculpture study');
 const {type,index,material,recipe,pose,finish,light}=item;
 let d=selectGeometry(createDefaultConfiguration(),type,index);
 d=selectMaterial(d,material,recipe);
 d=selectEnvironment(selectFinish(d,finish),light);
 d=selectBackground(d,'gradient');
 d.background.top='#272b42';d.background.bottom='#080b14';
 d.render.bloom.enabled=false;
 d.sculpture.transform.quaternion=poseQuaternion(pose);
 if(finish!=='polished')d.sculpture.finish.params.intensity=.22;
 if(id==='origami-1')d.sculpture.material.params.roughness=.34;
 if(type==='origami'||id==='inflated-2')d.render.exposure=1.45;
 d.camera.fov=29;
 d.animation.duration=12;
 d=preset(d,'orbit',{intensity:.56});
 d.metadata.name=item.name+' / '+item.surface;
 d.animation.autoplay=true;
 const wave=(path,start,end)=>makeTrack(d,path,'smooth',[[0,start],[6,end],[12,start]]);
 if(material==='holographic')wave('/sculpture/material/params/angle',d.sculpture.material.params.angle,-1.7);
 if(type==='origami')wave('/sculpture/generator/params/fold',d.sculpture.generator.params.fold,20);
 if(type==='inflated')wave('/sculpture/generator/params/inflation',d.sculpture.generator.params.inflation,.47);
 return cloneConfiguration(d);
}
