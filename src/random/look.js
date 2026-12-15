import {Color,SRGBColorSpace} from 'three';
import {MATERIALS,FINISHES,ENVIRONMENTS,defaults} from '../appearance/descriptors.js';
import {openSurface} from '../geometry/descriptors.js';
import {samples,vary} from './sampling.js';

const colour=(h,s,l)=>'#'+new Color().setHSL(h,s,l,SRGBColorSpace).getHexString();
const palette=seed=>samples(seed,'palette').unit('hue');
const tint=(hex,h,amount)=>'#'+new Color(hex).lerp(new Color(colour(h,.65,.66)),amount).getHexString();
const descriptor=(type,params)=>({type,version:1,params});

export function chooseMaterial(seed,family,transparent){
  const choices=Object.keys(MATERIALS).filter(k=>k!=='glass'||(!openSurface(family)&&!transparent));
  const type=samples(seed,'material').pick('type',choices);
  const r=samples(seed,'material/'+type),spec=MATERIALS[type],h=palette(seed);
  const start={...defaults(spec.params),...r.pick('preset',spec.presets).params};
  const p=vary(spec.params,start,{
    metalness:[Math.max(0,start.metalness-.09),Math.min(1,start.metalness+.07)],
    roughness:[Math.max(.025,start.roughness-.09),start.roughness+.1],
    anisotropyRotation:[-3.14,3.14],angle:[-3.14,3.14],
    transmission:[.83,1],ior:[1.32,1.68],emissiveIntensity:[.4,1.45],
    filmMin:[120,350],filmMax:[410,790],
  },r);
  p.color=tint(start.color,h,r.between('tint',.025,.18));
  if(type==='rubber'||type==='ceramic')p.color=colour(h,r.centred('chroma',.28,.86),r.centred('light',.35,.75));
  if(type==='emissive')p.emissive=colour(h,.93,r.centred('light',.47,.64));
  if(type==='glass')p.attenuationColor=tint(start.attenuationColor,h,.38);
  if(type==='copper')p.patinaColor=tint(start.patinaColor,h,.17);
  return descriptor(type,p);
}

export function chooseFinish(seed,material){
  const r=samples(seed,'finish');
  // Smooth and directional surfaces preserve highlights on transparent and
  // optical substrates. Patina already carries detail of its own.
  const subtle=['glass','holographic','copper'].includes(material);
  const type=r.pick('type',[...Object.keys(FINISHES),'polished',...(subtle?['polished','polished']:[])]);
  const fields=FINISHES[type].params;
  const p=vary(fields,defaults(fields),{
    roughnessAdjustment:[-.06,.07],scale:[.75,5.5],orientation:[-3.14,3.14],
    intensity:subtle?[.12,.38]:[.2,.66],density:[12,44],length:[.15,.52],
  },samples(seed,'finish/'+type));
  return descriptor(type,p);
}

export function lightStudio(seed,d){
  const r=samples(seed,'lighting');
  const {material,generator}=d.sculpture;
  const reflective=material.type==='glass'||openSurface(generator.type)&&material.params.metalness>.6;
  const choices=reflective?['legacy-studio','softbox','gallery']:
    material.type==='rubber'?['gallery','softbox','legacy-studio']:['legacy-studio',...Object.keys(ENVIRONMENTS)];
  const type=r.pick('type',choices);
  const emissive=material.type==='emissive';
  if(type==='legacy-studio'){
    d.lighting=descriptor(type,{
      environment:Number(r.centred('intensity',.86,1.28).toFixed(2)),
      environmentRotation:Math.round(r.between('rotation',-180,180)),
      rim:Number(r.centred('rim',3,6.2).toFixed(1)),
    });
  }else{
    const fields=ENVIRONMENTS[type].params;
    d.lighting=descriptor(type,vary(fields,defaults(fields),{
      intensity:[.9,1.42],rotation:[-3.14,3.14],
    },r));
  }
  d.render.exposure=Math.round(r.centred('exposure',.89,1.19)*20)/20;
  d.render.bloom.strength=Number((emissive?r.centred('glow',.24,.48):r.centred('glow',.06,.19)).toFixed(2));
}

export function chooseBackground(seed,material){
  const r=samples(seed,'background');
  const opaque=material==='glass';
  const type=r.pick('type',['solid','solid','gradient','gradient','gradient','gradient','environment',...(opaque?[]:['transparent'])]);
  const h=palette(seed)+r.pick('offset',[.03,.43,.53,.64]);
  const light=material==='rubber'?.04:0;
  if(type==='solid')return {type,color:colour(h,r.centred('chroma',.15,.52),light+r.centred('light',.04,.16))};
  if(type==='gradient')return {type,
    top:colour(h,r.centred('chroma',.14,.4),light+r.centred('top',.22,.51)),
    bottom:colour(h+.065,.37,light+r.centred('bottom',.025,.095))};
  return {type};
}
