import {createClock} from '../animation/clip.js';
import {createRenderSession} from './renderer.js';
import {createLegacyMotion} from './motion.js';
import {cloneConfiguration} from '../configuration/schema.js';

/** Editor-free host. With invalidate, the consumer owns scheduling (e.g. R3F). */
export function mountSculpture(canvas,configuration,{interactive=true,automatic=true,renderer,invalidate,onError=()=>{},observe=true}={}){
  let config=cloneConfiguration(configuration),session,observer,disposed=false,frame=0,last=0,drag=null,dragStart=null,x=0,y=0,px=0,py=0,progress=0;
  const win=canvas.ownerDocument.defaultView,page=canvas.ownerDocument,events=new win.AbortController(),reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
  const motion=createLegacyMotion(config),rotation=motion.rotation;
  const clock=createClock(),authored=()=>config.animation.tracks.length>0;
  function label(){canvas.setAttribute('aria-label',config.metadata.name+(interactive?'. Drag or use arrow keys to rotate.':''));}
  function resetClip(){
    label();
    clock.configure(config.animation,true,automatic&&!reduced.matches);
    motion.reset(authored()?[0,0,0,1]:config.sculpture.transform.quaternion);
  }
  const previous={tabIndex:canvas.tabIndex,label:canvas.getAttribute('aria-label'),touch:canvas.style.touchAction};
  const on=(target,type,fn,options={})=>target.addEventListener(type,fn,{...options,signal:events.signal});
  const enabled=()=>!authored()&&automatic&&config.interaction.motion&&!reduced.matches;
  function request(){if(disposed||page.hidden)return;if(invalidate){invalidate();return;}if(!frame)frame=win.requestAnimationFrame(now=>{frame=0;step(last?(now-last)/1000:1/60);last=now;});}
  function step(dt=1/60){if(disposed||page.hidden)return false;try{
    if(authored()){
      rotation.step(0,{motion:false});
      session.draw({time:clock.tick(dt),offset:rotation.current});
      if(clock.playing)request();
      return clock.playing;
    }
    const moving=rotation.step(Math.min(Math.max(dt,0),.05),{motion:enabled(),turntable:automatic&&config.interaction.turntable,speed:config.interaction.speed,pointerX:px,pointerY:py});session.draw({orientation:rotation.current.toArray()});if(moving)request();return moving;}catch(error){dispose();onError(error);return false;}}
  function finish(cancel=false){if(drag===null)return;const id=drag;drag=null;if(cancel)motion.reset(dragStart??config.sculpture.transform.quaternion);else rotation.end();dragStart=null;if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);px=py=0;request();}
  function resize(w=canvas.clientWidth,h=canvas.clientHeight,dpr=win.devicePixelRatio){if(!disposed){session.resize(Math.max(1,w),Math.max(1,h),dpr);request();}}
  function dispose(){if(disposed)return;disposed=true;clock.pause();events.abort();win.cancelAnimationFrame(frame);frame=0;observer?.disconnect();if(drag!==null&&canvas.hasPointerCapture(drag))canvas.releasePointerCapture(drag);drag=null;session?.dispose();canvas.tabIndex=previous.tabIndex;canvas.style.touchAction=previous.touch;if(previous.label===null)canvas.removeAttribute('aria-label');else canvas.setAttribute('aria-label',previous.label);}
  try{
    session=createRenderSession({canvas,configuration:config,renderer});canvas.tabIndex=interactive?0:-1;resetClip();if(interactive)canvas.style.touchAction='none';
    on(canvas,'pointerdown',e=>{if(!interactive||e.button!==0||!e.isPrimary||drag!==null)return;e.preventDefault();canvas.focus({preventScroll:true});drag=e.pointerId;x=e.clientX;y=e.clientY;canvas.setPointerCapture(drag);dragStart=motion.orientation();clock.pause();rotation.start();request();});
    on(canvas,'pointermove',e=>{if(!interactive)return;if(drag===e.pointerId){rotation.drag(e.clientX-x,e.clientY-y);x=e.clientX;y=e.clientY;}else if(drag===null){if(authored())return;const r=canvas.getBoundingClientRect();px=(e.clientX-r.left)/Math.max(1,r.width)*2-1;py=(e.clientY-r.top)/Math.max(1,r.height)*2-1;}request();});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])on(canvas,type,e=>{if(e.pointerId===drag)finish(type==='pointercancel');});
    on(canvas,'pointerleave',()=>{if(drag===null&&!authored()){px=py=0;request();}});
    on(canvas,'keydown',e=>{if(!interactive)return;if(e.key==='Escape'){finish(true);return;}const d={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];if(!d||drag!==null)return;e.preventDefault();clock.pause();rotation.start();rotation.drag(...d);rotation.end();px=py=0;request();});
    on(canvas,'wheel',e=>{if(!interactive||!enabled()||drag!==null)return;e.preventDefault();progress=Math.max(0,Math.min(1,progress+e.deltaY*.0008));rotation.scroll(progress,config.interaction.speed,true);request();},{passive:false});
    on(reduced,'change',()=>{if(reduced.matches){clock.pause();finish();rotation.freeze();px=py=0;}request();});
    on(page,'visibilitychange',()=>{finish();win.cancelAnimationFrame(frame);frame=0;last=0;clock.suspend();request();});
    on(win,'blur',()=>finish());on(win,'pagehide',e=>{if(!e.persisted)dispose();else{win.cancelAnimationFrame(frame);frame=0;last=0;}});on(win,'pageshow',request);
    on(canvas,'webglcontextlost',e=>{e.preventDefault();dispose();onError(new Error('Graphics context lost. Remount to retry.'));});
    if(observe){observer=new win.ResizeObserver(()=>resize());observer.observe(canvas);resize();}else request();
  }catch(error){dispose();throw error;}
  return {session,step,resize,request,update(candidate){const next=cloneConfiguration(candidate);session.update(next);finish();config=next;resetClip();request();},
    play(){if(!disposed&&drag===null){clock.play();request();}},
    pause(){clock.pause();},
    restart(){if(!disposed&&drag===null){clock.restart();request();}},
    seek(t){if(disposed)return;clock.seek(t);request();},
    get time(){return clock.time;},get playing(){return clock.playing;},
    evaluate(time,{motion:active=true}={}){
      if(authored()){clock.seek(time);session.draw({time:clock.time,offset:rotation.current});}
      else session.draw({time,motion:active&&!reduced.matches});
    },get diagnostics(){return {disposed,pendingFrame:!!frame,...session.diagnostics};},dispose};
}
