import React, {useEffect, useRef} from 'react';
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {mountSculpture} from '../../src/runtime/player.js';

// Owns the complete render pipeline inside a dedicated Canvas. No second RAF.
export function SculpturePipeline({configuration,interactive=true,automatic=true,onReady,onError}) {
 const {gl,size,invalidate,viewport}=useThree(),player=useRef(null);
 useEffect(()=>{
  const p=mountSculpture(gl.domElement,configuration,{renderer:gl,invalidate,observe:false,interactive,automatic,onError});
  player.current=p;onReady?.(p);
  return ()=>{player.current=null;p.dispose();};
 },[gl,configuration,interactive,automatic,invalidate]);
 useEffect(()=>{player.current?.resize(size.width,size.height,viewport.dpr);},[size.width,size.height,viewport.dpr,configuration,interactive,automatic]);
 useFrame((_,dt)=>player.current?.step(dt),1);
 return null;
}
export function SculptureCanvas(props) {
 return <Canvas frameloop="demand" gl={{alpha:true,premultipliedAlpha:false,antialias:props.configuration.render.quality.antialias}} dpr={[1,props.configuration.render.quality.maxDpr]}><SculpturePipeline {...props}/></Canvas>;
}
