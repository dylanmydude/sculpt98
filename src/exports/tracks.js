import {AnimationClip,NumberKeyframeTrack,QuaternionKeyframeTrack,VectorKeyframeTrack,InterpolateDiscrete} from 'three';
import {WEIGHT,ROTATION} from '../animation/clip.js';

// Include held ends so an early final key still yields the full authored duration.
function keysFor(track,{duration,rate}){
  const keys=track.keyframes.slice();
  if(keys[0].time>0)keys.unshift({time:0,value:keys[0].value});
  if(keys.at(-1).time<duration)keys.push({time:duration,value:keys.at(-1).value});
  return keys.map(k=>({time:Math.fround(k.time/rate),value:k.value}));
}

export function trackLoss(track,animation,options){
  if(!options.includeAnimation)return 'Static frame selected. This track is frozen at the sample time.';
  if(track.target!==WEIGHT&&!track.target.startsWith('/sculpture/transform/')){
    return 'Procedural, lighting and material curves require code export. Mesh properties use the selected frame where representable.';
  }
  const keys=keysFor(track,animation);
  if(keys.some((k,i)=>i&&k.time<=keys[i-1].time))return 'Key times coincide at glTF float32 precision. Increase the spacing or use code export.';
  return '';
}

export function meshClip(object,animation,options){
  const tracks=[];
  for(const track of animation.tracks){
    if(trackLoss(track,animation,options))continue;
    const morph=track.target===WEIGHT;
    const property=morph?'morphTargetInfluences':track.target.split('/').at(-1);
    const Type=morph?NumberKeyframeTrack:track.target===ROTATION?QuaternionKeyframeTrack:VectorKeyframeTrack;
    const keys=keysFor(track,animation),times=keys.map(k=>k.time);
    const smooth=track.interpolation==='smooth';
    const values=keys.flatMap(({value})=>{
      const v=[].concat(value),zero=v.map(()=>0);
      return smooth?[...zero,...v,...zero]:v;
    });
    object.traverse(node=>{
      if(morph?!node.morphTargetInfluences:node!==object)return;
      const channel=new Type(node.uuid+'.'+property,times,values);
      if(track.interpolation==='step')channel.setInterpolation(InterpolateDiscrete);
      // r187 GLTFExporter recognizes the same marker as GLTFLoader. Zero Hermite
      // tangents reproduce u²(3-2u) exactly. This track is only used for encoding.
      if(smooth){
        channel.createInterpolant=()=>{throw new Error('Export-only cubic channel');};
        channel.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=true;
      }
      tracks.push(channel);
    });
  }
  return tracks.length?new AnimationClip('Sculpture',animation.duration/animation.rate,tracks):null;
}
