// Versioned, data-only controls. Integer fields define the fixed mesh layout.
const number=(label,min,max,step,value,units='units')=>({
  type:'number',label,min,max,step,default:value,units,animatable:true,topology:false,export:'cpu-mesh'
});
const count=(label,min,max,value)=>({
  ...number(label,min,max,1,value,'count'),type:'integer',animatable:false,topology:true
});
const family=(label,params,resolution,presets,capabilities={})=>{
  const quality={};
  for(const [level,key] of [['preview','min'],['standard','default'],['export','max']]){
    quality[level]=Object.fromEntries(Object.entries(resolution).map(([id,field])=>[id,field[key]]));
  }
  return {label,version:1,category:'Procedural Sculptures',params,resolution,quality,presets,
    capabilities:{topology:'closed-orientable',hardEdges:false,uv:true,export:'cpu-mesh',...capabilities}};
};
export const foldedFamilies={
  inflated:family('Inflated geometry',{
    width:number('Width',1.4,3.5,.05,3),
    height:number('Height',1.4,3.5,.05,2.55),
    inflation:number('Inflation depth',.3,1.4,.05,.78),
    rounding:number('Corner rounding',0,1,.01,.25,'fraction'),
    tension:number('Surface tension',0,1,.01,.55,'fraction'),
    seam:number('Seam inset',0,.2,.01,.09,'fraction'),
    seamWidth:number('Seam width',.08,.32,.01,.13,'fraction'),
    pleats:count('Edge gathers',4,16,12),
    lobes:count('Lobes',0,8,0)
  },{
    segments:count('Perimeter segments',64,192,112),
    rings:count('Profile rings',36,104,56)
  },[
    {name:'Satin pillow',params:{}},
    {name:'Foil blossom',params:{width:3.2,height:3.2,rounding:1,inflation:.88,tension:.36,pleats:14,lobes:7,seam:.12}},
    {name:'Puffed arch',params:{width:1.95,height:3.45,rounding:.72,inflation:1.08,tension:.82,pleats:9,lobes:3,seam:.17,seamWidth:.2}}
  ]),
  shell:family('Shells',{
    growth:number('Spiral growth',1.25,1.85,.01,1.32,'log radius per turn'),
    turns:number('Turns',.85,2.5,.05,2.2,'turns'),
    aperture:number('Aperture radius',.2,.48,.01,.45,'fraction'),
    thickness:number('Wall thickness',.08,.38,.01,.15,'fraction'),
    ridges:count('Growth ridges',0,32,24),
    ridgeDepth:number('Ridge depth',0,.09,.005,.045,'fraction'),
    lift:number('Axial rise',0,2.2,.05,.35,'ratio')
  },{
    segments:count('Spiral segments',112,384,224),
    section:count('Section segments',20,56,32)
  },[
    {name:'Nautilus',params:{}},
    {name:'Spindle shell',params:{growth:1.49,turns:2.45,aperture:.34,lift:1.85,ridges:32,ridgeDepth:.075,thickness:.22}},
    {name:'Fluted horn',params:{growth:1.82,turns:.95,aperture:.48,lift:.7,ridges:9,ridgeDepth:.085,thickness:.3}}
  ],{hardEdges:true,inflation:false}),
  origami:family('Origami',{
    template:{type:'string',label:'Crease template',enum:['lotus','fan','concertina'],default:'lotus',units:'',animatable:false,topology:true,export:'cpu-mesh'},
    fold:number('Fold angle (°)',8,68,1,51,'degrees'),
    flare:number('Flare angle (°)',-30,30,1,-12,'degrees'),
    width:number('Width',1.6,3.8,.05,3.65),
    height:number('Height',1.6,3.8,.05,3.65)
  },{
    subdivision:count('Panel subdivisions',2,24,8)
  },[
    {name:'Lotus star',params:{}},
    {name:'Pleated fan',params:{template:'fan',width:3.7,height:2.6,fold:44,flare:6}},
    {name:'Concertina',params:{template:'concertina',width:3.25,height:2.15,fold:58,flare:-17}}
  ],{topology:'open-orientable',parts:'panel-NNN',hardEdges:true,inflation:false})
};
