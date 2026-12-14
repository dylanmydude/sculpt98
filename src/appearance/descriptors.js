// Version 1 optical models, not measured spectral datasets. No renderer or editor imports.
const n=(label,min,max,step,value,units='')=>({type:'number',label,min,max,step,default:value,units,animatable:true,export:'physical'});
const color=(label,value)=>({type:'string',format:'color',label,default:value,animatable:true,export:'physical'});
const rough=value=>n('Roughness',0,1,.01,value),metal=value=>n('Metalness',0,1,.01,value);
const coat=value=>n('Clearcoat',0,1,.01,value),reflect=value=>n('Specular reflectivity',0,1,.01,value);
const base=(value,r,m=0)=>({color:color('Colour',value),roughness:rough(r),metalness:metal(m)});
const film=(strength,ior,min,max)=>({iridescence:n('Iridescence',0,1,.01,strength),iridescenceIOR:n('Film IOR',1,2.5,.01,ior),filmMin:n('Film minimum',0,1200,5,min,'nm'),filmMax:n('Film maximum',0,1200,5,max,'nm')});
const preset=(name,params={})=>({name,params});
const material=(label,params,presets)=>({label,version:1,params,presets});
const seed={type:'integer',label:'Texture seed',min:0,max:4294967295,step:1,default:1,units:'',animatable:false,export:'baked-map'};
const baked=descriptor=>({...descriptor,animatable:false,export:'baked-map'});
const optical=(...args)=>({...n(...args),export:'shader'});
export const MATERIALS={
 chrome:material('Polished chrome',{...base('#f0f1f5',.07,1)},[preset('Mirror'),preset('Satin',{roughness:.24})]),
 aluminium:material('Aluminium',{...base('#d8dde4',.22,1),anisotropy:n('Anisotropy',0,1,.01,.55),anisotropyRotation:n('Anisotropy direction',-3.14,3.14,.01,0,'rad')},[preset('Machined'),preset('Soft silver',{roughness:.38,anisotropy:.2})]),
 gold:material('Gold',{...base('#ffd278',.16,1)},[preset('24 carat'),preset('Rose alloy',{color:'#edab98',roughness:.24})]),
 titanium:material('Anodised titanium',{...base('#b9bdc8',.21,1),...film(1,1.45,180,480),clearcoat:coat(.25)},[preset('Spectrum'),preset('Violet oxide',{filmMin:320,filmMax:370,roughness:.13})]),
 glass:material('Glass',{...base('#ffffff',.03),transmission:n('Transmission',0,1,.01,1),ior:n('Index of refraction',1,2.333,.01,1.5),thickness:n('Optical thickness',0,3,.01,.5,'units'),attenuationColor:color('Absorption colour','#ddf5ed'),attenuationDistance:n('Absorption distance',.1,20,.1,4,'units'),specularIntensity:reflect(1),clearcoat:coat(.1)},[preset('Clear'),preset('Frosted',{roughness:.38,thickness:.8}),preset('Amber',{color:'#fff2dd',attenuationColor:'#d28b31',attenuationDistance:1.2})]),
 ceramic:material('Ceramic',{...base('#f0ece3',.2),clearcoat:coat(.85),clearcoatRoughness:n('Clearcoat roughness',0,1,.01,.08),specularIntensity:reflect(1)},[preset('Porcelain'),preset('Celadon',{color:'#699e8b',roughness:.28}),preset('Unglazed',{color:'#b77751',roughness:.78,clearcoat:0})]),
 rubber:material('Rubber',{...base('#272a30',.85),specularIntensity:reflect(.35)},[preset('Graphite'),preset('Vermilion',{color:'#a22f21',roughness:.7})]),
 pearlescent:material('Pearlescent',{...base('#ede2ee',.27,.08),...film(.85,1.35,220,650),clearcoat:coat(1),clearcoatRoughness:n('Clearcoat roughness',0,1,.01,.12),specularIntensity:reflect(1)},[preset('Nacre'),preset('Lavender',{color:'#b6a6d9',filmMin:350,filmMax:800})]),
 emissive:material('Emissive',{...base('#20252a',.3),emissive:color('Emission colour','#4fe8ff'),emissiveIntensity:n('Emission intensity',0,12,.1,3)},[preset('Ice light'),preset('Hot coral',{emissive:'#ff4824',emissiveIntensity:4})]),
 copper:material('Oxidised copper',{
  color:baked(color('Copper colour','#eb945f')),patinaColor:baked(color('Patina colour','#49b59f')),
  coverage:baked(n('Patina coverage',0,1,.01,.48)),
  corrosionScale:baked({...n('Corrosion scale',1,16,1,4),type:'integer'}),
  variation:baked(n('Corrosion variation',0,1,.01,.76)),seed,
  roughness:n('Overall roughness',0,1,.01,.85),metalness:metal(.98),
  copperRoughness:baked(n('Copper roughness',0,1,.01,.27)),
  patinaRoughness:baked(n('Patina roughness',0,1,.01,.97)),
  patinaMetalness:baked(n('Patina metalness',0,1,.01,.06)),
 },[
  preset('Verdigris'),
  preset('Fire gilded',{color:'#ffb46b',patinaColor:'#602919',coverage:.27,corrosionScale:8,variation:.9,copperRoughness:.16,seed:472}),
  preset('Tidal relic',{color:'#b67445',patinaColor:'#36b5b2',coverage:.71,corrosionScale:2,variation:1,patinaRoughness:.89,seed:79}),
 ]),
 holographic:material('Holographic',{
  ...base('#f5fbff',.19,.72),specularIntensity:reflect(1),
  dispersionStrength:optical('Colour dispersion',0,4,.01,1.4),
  angle:optical('Grating angle',-3.14,3.14,.01,.62,'rad'),
  intensity:optical('Hologram intensity',0,1,.01,.96),
  saturation:optical('Colour saturation',0,1,.01,.98),
  patternScale:optical('Pattern scale',0,8,.01,.8),
 },[
  preset('Prism foil'),
  preset('Opal mist',{color:'#f6d5ff',roughness:.31,metalness:.29,dispersionStrength:.74,saturation:.61,angle:-.96,patternScale:.23}),
  preset('Laser etch',{color:'#abd8ff',roughness:.11,metalness:.88,dispersionStrength:2.35,angle:1.4,patternScale:4.8}),
 ]),
};
const finish=(label,intensity,scale,directional,extra={})=>({label,version:1,params:{intensity:n('Finish intensity',0,1,.01,intensity),scale:n('UV repeat scale',.25,16,.25,scale),...(directional?{orientation:n('Finish orientation',-3.14,3.14,.01,0,'rad')}:{}),seed,...extra}});
export const FINISHES={
 polished:{label:'Polished',version:1,params:{roughnessAdjustment:n('Roughness adjustment',-.4,.4,.01,0)}},
 brushed:finish('Brushed',.5,3,true),
 hammered:finish('Hammered',.55,2,false),
 scratched:finish('Scratched',.5,2,true,{density:n('Scratch density',4,64,1,24),length:n('Scratch length',.05,.8,.01,.35)}),
 sandblasted:finish('Sandblasted',.55,4,false),
 ribbed:finish('Ribbed',.5,3,true),
};
const environment=(label,panels,key,rim,fill)=>({label,version:1,panels,key,rim,fill,params:{intensity:n('Environment intensity',0,3,.01,1),rotation:n('Environment rotation',-3.14,3.14,.01,0,'rad'),key:n('Key light',0,8,.1,key.power),rim:n('Rim light',0,8,.1,rim.power),fill:n('Fill light',0,8,.1,fill.power)}});
const panel=(p,s,c,power)=>({p,s,c,power});
export const ENVIRONMENTS={
 softbox:environment('Neutral softbox',[panel([-4,4,4],[4,6],'#ffffff',5),panel([4,1,3],[3,5],'#dae6ff',3),panel([0,5,-2],[4,3],'#ffffff',4)],panel([-3,4,5],[4,5],'#ffffff',3),panel([4,1,1],[2,4],'#e4edff',2),panel([-2,-2,3],[3,3],'#ffffff',1)),
 rim:environment('Hard rim',[panel([-4,1,-3],[.4,6],'#d8eaff',8),panel([4,1,-2],[.5,6],'#ffffff',8),panel([0,5,3],[2,1],'#ffffff',2)],panel([0,3,5],[2,2],'#ffffff',1),panel([4,1,-2],[.5,5],'#d6e7ff',7),panel([-4,0,-2],[.6,5],'#ffffff',5)),
 gallery:environment('Warm gallery',[panel([-3,5,3],[3,3],'#ffe0af',5),panel([4,3,-2],[2,4],'#fff0d4',3),panel([-2,-2,4],[4,2],'#d7c5ac',1)],panel([-3,5,4],[3,3],'#ffe1b6',4),panel([4,3,-2],[2,3],'#fff0d9',2),panel([-2,-2,2],[3,3],'#d5c0a8',.6)),
 product:environment('Dark product studio',[panel([-4,3,4],[.8,6],'#ffffff',5),panel([4,0,2],[.5,5],'#a5bdde',3),panel([0,5,-2],[3,.5],'#ffffff',4)],panel([-3,4,5],[1,5],'#ffffff',2),panel([4,0,2],[.5,4],'#afc4e2',3),panel([-2,-3,1],[2,2],'#ffffff',.2)),
};
export const defaults=descriptors=>Object.fromEntries(Object.entries(descriptors).map(([k,d])=>[k,d.default]));
