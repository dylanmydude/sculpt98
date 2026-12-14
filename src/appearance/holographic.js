import {Vector2} from 'three';

// A stylised diffraction grating, deliberately independent of Three's thin
// film model. Object coordinates anchor the pattern across UV chart seams.
// Use the post-finish normal and suppress unresolved fringes at grazing angles.
const grating=`
 vec3 holoView=normalize(vViewPosition);
 float holoFacing=clamp(dot(holoView,normal),0.,1.);
 float holoSlope=dot(reflect(-holoView,normal).xy,holoAxis);
 float holoGroove=dot(holoPosition.xy,holoAxis)+0.24*holoPosition.z;
 float holoPhase=holoDispersion*(1.-holoFacing+0.30*holoSlope)+holoScale*holoGroove;
 float holoBand=1.-smoothstep(0.20,0.65,fwidth(holoPhase));
 vec3 holoRGB=0.5+0.5*cos(6.2831853*(holoPhase+vec3(0.,0.6666667,0.3333333)));
 vec3 holoTint=mix(vec3(1.),0.095+1.45*holoRGB*holoRGB,holoSaturation*holoBand);
 float holoMix=holoIntensity*(1.-0.35*roughnessFactor);
 diffuseColor.rgb=mix(diffuseColor.rgb,holoTint*diffuseColor.rgb,holoMix);
`;

function after(source,chunk,code){
 const marker='#include <'+chunk+'>';
 if(!source.includes(marker))throw new Error('Holographic material needs Three.js r187 shader chunk '+chunk);
 return source.replace(marker,marker+'\n'+code);
}

export function createHolographic(material){
 const uniforms={holoAxis:{value:new Vector2()},holoDispersion:{value:0},holoScale:{value:0},holoSaturation:{value:0},holoIntensity:{value:0}};
 material.customProgramCacheKey=()=> 'ribbon-diffraction-r187-v1';
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  const position='varying vec3 holoPosition;\n';
  shader.vertexShader=position+after(shader.vertexShader,'project_vertex','holoPosition=transformed;');
  shader.fragmentShader=position+`
   uniform vec2 holoAxis;
   uniform float holoDispersion,holoScale,holoSaturation,holoIntensity;
  `+after(shader.fragmentShader,'normal_fragment_maps',grating);
 };
 return {
  update(p){
   uniforms.holoAxis.value.set(Math.cos(p.angle),Math.sin(p.angle));
   uniforms.holoDispersion.value=p.dispersionStrength;
   uniforms.holoScale.value=p.patternScale;
   uniforms.holoSaturation.value=p.saturation;
   uniforms.holoIntensity.value=p.intensity;
  },
 };
}
