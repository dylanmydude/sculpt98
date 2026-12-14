// Field edits can change genus and component count. Never infer correspondence.
const n=(label,min,max,step,value,extra={})=>({
  label,min,max,step,default:value,type:'number',units:'units',
  animatable:false,topology:true,export:'cpu-mesh',...extra,
});
const i=(label,min,max,value)=>n(label,min,max,1,value,{type:'integer',units:'count'});
function implicit(label,params,presets,[preview,standard,high],options={}){
  return {
    label,category:'Procedural Sculptures',version:1,params,presets,
    resolution:{grid:i('Grid cells per axis',preview,high,standard)},
    quality:{preview:{grid:preview},standard:{grid:standard},export:{grid:high}},
    capabilities:{topology:'closed-orientable',implicit:true,uv:true,hardEdges:false,export:'cpu-mesh',...options},
  };
}

const orbit=[
  [-.94,.38,.38,.68],[-.33,1.05,-.18,.66],[.73,.81,-.36,.67],
  [1.03,-.24,.1,.71],[.16,-.98,.42,.74],[-.93,-.7,-.16,.65],
];
const sources={};
for(const [k,row] of orbit.entries()){
  const source=k+1;
  for(const [j,field] of ['x','y','z','radius'].entries()){
    const label='Source '+source+' '+(j===3?'radius':field.toUpperCase());
    sources[field+source]=n(label,j===3 ? .4 : -1.3,j===3 ? 1 : 1.3,.01,row[j],{source});
  }
}
function liquidPreset(name,points,options){
  const params={...options,count:points.length};
  for(const [k,[x,y,z,radius]] of points.entries()){
    const id=k+1;
    Object.assign(params,{['x'+id]:x,['y'+id]:y,['z'+id]:z,['radius'+id]:radius});
  }
  return {name,params};
}
export const implicitFamilies={
  liquid:implicit('Liquid forms',{
    count:i('Sources',2,6,6),blend:n('Blend width',.15,.9,.01,.57),
    threshold:n('Surface threshold',.7,1.3,.01,1),jitter:n('Seeded offset',0,.25,.01,.06),
    seed:i('Source seed',0,4294967295,19),...sources,
  },[
    {name:'Mercury orbit',params:{}},
    liquidPreset('Tidal bloom',[
      [0,0,.2,.9],[-1.06,.58,-.38,.59],[.45,1.23,.18,.56],[1.18,-.16,-.13,.63],
      [-.29,-1.12,.14,.75],
    ],{blend:.54,jitter:.12,seed:34}),
    liquidPreset('Quicksilver',[
      [-.75,-.86,.03,.88],[.39,-.61,-.36,.52],[-.37,.28,.06,.58],[.39,1,.26,.77],
    ],{blend:.76,jitter:.04,seed:152}),
  ],[20,32,48]),
  gyroid:implicit('Gyroid',{
    frequency:n('Cycles per unit',.3,.52,.01,.4),
    isovalue:n('Isovalue',-.4,.4,.01,.02),
    thickness:n('Sheet half-band',.46,.83,.01,.64),
    domain:n('Domain size',2.2,3.2,.05,2.85),
    envelope:n('Envelope exponent',2,10,.5,8),
    x:n('X proportion',.65,1.25,.05,1),y:n('Y proportion',.65,1.25,.05,1),
    z:n('Z proportion',.65,1.25,.05,1),
  },[
    {name:'Labyrinth',pose:[-.82,-.65,-.3],params:{}},
    {name:'Sea sponge',pose:[-.82,-.65,-.3],params:{frequency:.48,isovalue:-.1,thickness:.83,domain:3.1,envelope:2}},
    {name:'Porcelain weave',pose:[.8,-.58,0],params:{frequency:.36,isovalue:.34,thickness:.67,domain:2.75,envelope:4,x:.7,y:1.25,z:.8}},
  ],[22,30,40],{inflation:false}),
};
