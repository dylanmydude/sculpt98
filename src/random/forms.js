import {GEOMETRIES,MODIFIERS,defaults,inflationConflict,openSurface} from '../geometry/descriptors.js';
import {createDefaultConfiguration,poseQuaternion} from '../configuration/legacy.js';
import {CONTROL_GROUPS,SHAPE_PRESETS} from '../settings.js';
import {VARIATIONS} from '../variations.js';
import {samples,vary} from './sampling.js';

const ribbonFields=Object.fromEntries(CONTROL_GROUPS.shape.map(([key,,min,max,step])=>[key,{min,max,step}]));
const families=['ribbon',...Object.keys(GEOMETRIES)];
const delicate=['star','ribbon','mobius','torus-knot','rings','origami','shell','liquid','gyroid'];
const ranges={
  star:{inner:[.55,.88],bevel:[.025,.055]},
  tetrahedron:{size:[1.25,2.3]},octahedron:{size:[1.25,2.3]},
  sphere:{radius:[1.15,1.9]},
  torus:{radius:[1.15,1.7]},
  mobius:{radius:[1.25,1.85]},
  helix:{tube:[.11,.2]},
  rings:{spacing:[1.225,1.3],angle:[1.25,1.57]},
  liquid:{blend:[.46,.82],jitter:[.01,.12],threshold:[.89,1.1]},
  gyroid:{thickness:[.59,.8],domain:[2.55,3.15]},
  shell:{thickness:[.12,.28]},
};

export function chooseForm(seed,{inflate,transmission}){
  const type=samples(seed,'geometry').pick('family',families.filter(key=>
    !(inflate&&inflationConflict(key))&&!(transmission&&openSurface(key))));
  const r=samples(seed,'geometry/'+type);
  if(type==='ribbon'){
    const variation=r.pick('variation',Object.keys(VARIATIONS));
    const g=createDefaultConfiguration(variation).sculpture.generator;
    const base={...g.params,...r.pick('preset',Object.values(SHAPE_PRESETS))};
    g.params=vary(ribbonFields,base,{
      thickness:[.1,.2],width:variation==='petal'?[.72,1.02]:[.52,.75],
      spread:[1.05,1.28],fold:[1.05,1.55],bias:[-.32,.32],
    },r);
    return g;
  }
  const spec=GEOMETRIES[type],preset=r.pick('preset',spec.presets);
  const base={...defaults(spec.params),...preset.params};
  const p=vary(spec.params,base,ranges[type]??{},r);
  // Retain the connected arrangement of each group of liquid sources.
  if(type==='liquid'){
    p.count=base.count;
    for(let n=1;n<=6;n++){
      for(const axis of ['x','y','z']){
        const key=axis+n;
        p[key]=Number(Math.max(-1.3,Math.min(1.3,base[key]+r.centred(key,-.14,.14))).toFixed(2));
      }
    }
  }
  if(type==='mobius')p.turns=r.pick('turns',[1,1,3,5]);
  if(type==='torus-knot'){
    // Coprime windings, with more clearance on the denser paths.
    [p.p,p.q]=r.pick('winding',[[2,3],[2,5],[3,4],[3,5],[2,7]]);
    p.radius=Math.round(r.centred('radius',1.15,1.55)*20)/20;
    p.tube=Number(r.centred('tube',.09,p.q===3?.22:p.q===7?.12:.145).toFixed(2));
  }
  if(type==='rings')p.tube=Math.min(p.tube,Math.floor(p.radius*.18*100)/100);
  return {type,version:spec.version,params:p,resolution:defaults(spec.resolution)};
}

export function orientation(seed,g){
  const r=samples(seed,'view'),type=g.type;
  // Start flat forms facing the viewer. Give solids and alternating rings a
  // three-quarter view so the second face or interlock remains readable.
  const poses={cube:[.48,-.65,0],tetrahedron:[.05,-.25,.3],octahedron:[.32,-.48,0],
    gyroid:[-.71,-.58,-.15],helix:[.47,.1,0],rings:[.19,-.71,.12],
    star:[.27,-.26,0],inflated:[.18,-.38,0],origami:[.22,-.28,0],shell:[-.14,-.32,.15]};
  const [x,y,z]=type==='ribbon'?VARIATIONS[g.params.variation].pose:poses[type]??[.32,-.35,0];
  return poseQuaternion([x+r.centred('pitch',-.38,.38),y+r.centred('yaw',-.36,.36),z+r.between('roll',-.7,.7)]);
}

export function chooseModifiers(seed,{type,params}){
  const r=samples(seed,'stack'),soft=delicate.includes(type);
  const choices=Object.keys(MODIFIERS).filter(key=>key!=='inflate'||
    (!inflationConflict(type)&&['sphere','torus','helix','tetrahedron','octahedron'].includes(type)));
  const count=r.pick('length',soft?[0,1,1,1,2]:[1,1,2,2,3]);
  const stack=[];
  for(let i=0;i<count;i++){
    const kind=r.pick('slot-'+i,choices);
    choices.splice(choices.indexOf(kind),1);
    const s=samples(seed,'modifier/'+kind),sign=s.pick('sign',[-1,1]);
    const fields=MODIFIERS[kind].params;
    const ranges={
      twist:{angle:type==='cube'?[.25,.6]:soft?[.18,.55]:[.4,1.65]},
      bend:{angle:soft?[.1,.28]:[.18,.53]},
      taper:{start:[.78,.99],end:[1.05,1.25]},
      stretch:{x:[.8,1.25],y:[.8,1.35],z:[.8,1.22]},
      inflate:{distance:[.02,.09]},
      distortion:{amplitude:soft?[.015,.05]:[.035,.11],frequency:[.55,1.8],x:[.35,1],y:[.35,1],z:[.35,1]},
    };
    const p=vary(fields,defaults(fields),ranges[kind],s);
    if('axis' in p){
      const thin=['ribbon','star','torus','mobius','origami','inflated','rings'];
      p.axis=s.pick('axis',thin.includes(type)?['x','y']:fields.axis.enum);
      if(type==='rings')p.axis='y';
      // Taper the extrusion, keeping both triangulated star caps planar.
      if(type==='star'&&kind==='taper')p.axis='z';
      // The rounded box has broad face triangles between narrow edge strips.
      // Deform along the longest dimension to avoid folding a short side.
      if(type==='cube'){
        const lengths=[params.width,params.height,params.depth];
        p.axis=['x','y','z'][lengths.indexOf(Math.max(...lengths))];
      }
    }
    if('angle' in p)p.angle*=sign;
    if(kind==='taper'&&sign<0)[p.start,p.end]=[p.end,p.start];
    if(kind==='stretch'&&p.x===1&&p.y===1&&p.z===1)p.y=1.1;
    stack.push({id:'modifier-'+(i+1),type:kind,version:1,enabled:true,extent:'base-bounds',params:p});
  }
  return stack;
}
