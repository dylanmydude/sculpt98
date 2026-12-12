import * as THREE from 'three';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';

// Entirely procedural illumination. No HDR photograph or reference-image texture.
export function createStudio(renderer,scene) {
  if(!THREE.UniformsLib.LTC_FLOAT_1)RectAreaLightUniformsLib.init();
  const room=new THREE.Scene();room.background=new THREE.Color(0.018,0.015,0.026);
  const panels=[
    {p:[-4,3,5],s:[2.0,5],c:'#eee7ff',power:5},
    {p:[4,1,3],s:[1.1,5.5],c:'#36d9ff',power:5},
    {p:[0,6,-1],s:[3,2],c:'#ffffff',power:6},
    {p:[-3,-3,2],s:[2.5,1.3],c:'#8850ff',power:4},
    {p:[2,-1,-5],s:[2,4],c:'#ff53b7',power:5},
    {p:[-5,1,-3],s:[1.4,4],c:'#33c6d5',power:3},
  ];
  for(const panel of panels) {
    const m=new THREE.Mesh(new THREE.PlaneGeometry(...panel.s),new THREE.MeshBasicMaterial({color:new THREE.Color(panel.c).multiplyScalar(panel.power),side:THREE.DoubleSide}));
    m.position.set(...panel.p);m.lookAt(0,0,0);room.add(m);
  }
  const pmrem=new THREE.PMREMGenerator(renderer);
  const env=pmrem.fromScene(room,0.025,0.1,40,{size:256});
  scene.environment=env.texture;scene.environmentIntensity=0.85;
  pmrem.dispose();
  room.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  const key=new THREE.RectAreaLight('#e8e1ff',3,2,5);key.position.set(-3,4,5);key.lookAt(0,0,0);scene.add(key);
  const rim=new THREE.RectAreaLight('#64dfff',4.5,1.2,4);rim.position.set(4,0,2);rim.lookAt(0,0,0);scene.add(rim);
  const fill=new THREE.RectAreaLight('#f16fca',1.5,2,3);fill.position.set(-2,-3,1);fill.lookAt(0,0,0);scene.add(fill);
  return {
    update(config){rim.intensity=config.rim;scene.environmentIntensity=config.environment;scene.environmentRotation.y=THREE.MathUtils.degToRad(config.environmentRotation);},
    dispose(){env.dispose();scene.remove(key,rim,fill);},
  };
}

export function createPearlMaterial() {
  const w=512,h=128,data=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const u=x/w*Math.PI*2,v=y/h*Math.PI*2;
    const warp=u+.28*Math.sin(2*v-u);
    const film=.5+.27*Math.sin(3*warp+.9*Math.sin(v))+.16*Math.cos(2*v-warp)+.06*Math.sin(7*warp+2*v);
    const value=Math.round(THREE.MathUtils.clamp(film,0,1)*255),i=(y*w+x)*4;
    data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
  }
  const film=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);
  film.wrapS=film.wrapT=THREE.RepeatWrapping;film.magFilter=THREE.LinearFilter;film.minFilter=THREE.LinearMipmapLinearFilter;film.generateMipmaps=true;film.needsUpdate=true;
  const material=new THREE.MeshPhysicalMaterial({
    color:'#a7a2b2',metalness:0.9,roughness:0.18,
    iridescence:1,iridescenceIOR:1.8,
    iridescenceThicknessMinimum:180,iridescenceThicknessMaximum:720,iridescenceThicknessMap:film,
    clearcoat:.65,clearcoatRoughness:0.1,
    envMapIntensity:1.0,
  });
  const uniforms={filmSaturation:{value:2.05},filmContrast:{value:1.2},reflectionGain:{value:1}};
  // Grade the actual angle-dependent thin-film Fresnel before its F0 conversion.
  // This is an artistic extension of the physical model, not a rainbow overlay.
  // Pinned to Three r187; controls update shared uniforms without recompiling.
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=`uniform float filmSaturation;
uniform float filmContrast;
uniform float reflectionGain;
vec3 gradeFilm(vec3 rgb) {
  float y=dot(rgb,vec3(.2126,.7152,.0722));
  rgb=mix(vec3(y),rgb,filmSaturation);
  return clamp((rgb-.5)*filmContrast+.5,vec3(.001),vec3(.999));
}
`+shader.fragmentShader;
    const lights=THREE.ShaderChunk.lights_fragment_begin.replace(
      'material.iridescenceFresnel = mix(',
      'iridescenceFresnelDielectric = gradeFilm(iridescenceFresnelDielectric);\n iridescenceFresnelMetallic = gradeFilm(iridescenceFresnelMetallic);\n material.iridescenceFresnel = mix('
    );
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',lights)
      .replace('totalDiffuse + totalSpecular + totalEmissiveRadiance','totalDiffuse + totalSpecular * reflectionGain + totalEmissiveRadiance')
      .replace('( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat','( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat * reflectionGain');
  };
  material.customProgramCacheKey=()=> 'ribbon-film-grade-r187-v1';
  const neutral=new THREE.Color('#aaaaaf'),tint=new THREE.Color();
  return {
    material,
    update(config){
      material.iridescence=config.iridescence;material.iridescenceIOR=config.filmIOR;
      material.iridescenceThicknessMinimum=config.filmMin;material.iridescenceThicknessMaximum=config.filmMax;
      material.roughness=config.roughness;material.clearcoat=config.clearcoat;
      material.color.copy(neutral).lerp(tint.set(config.baseTint),config.tintMix);
      uniforms.filmSaturation.value=config.saturation;uniforms.filmContrast.value=config.contrast;uniforms.reflectionGain.value=config.specular;
    },
    dispose(){film.dispose();material.dispose();},
  };
}
