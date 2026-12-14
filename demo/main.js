import {exhibits,exhibit} from './exhibits.js';
import {studies,study} from './clips.js';
import {createClock} from '../src/animation/clip.js';
import {parseConfiguration,cloneConfiguration} from '../src/configuration/schema.js';
import {createRenderSession} from '../src/runtime/renderer.js';
import {createLegacyMotion} from '../src/runtime/motion.js';

const canvas=document.getElementById('scene'),viewport=document.getElementById('viewport'),status=document.getElementById('status'),animate=document.getElementById('animate');
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),events=new AbortController();
const listen=(target,event,fn)=>target.addEventListener(event,fn,{signal:events.signal});
let session,observer,frame=0,last=0,disposed=false;
function dispose(){if(disposed)return;disposed=true;events.abort();cancelAnimationFrame(frame);observer?.disconnect();session?.dispose();}
try{
  const response=await fetch(new URL('./sculpture.json',import.meta.url));if(!response.ok)throw new Error('Configuration could not be loaded');
  let configuration=parseConfiguration(await response.text());
  const legacy=cloneConfiguration(configuration),examples={...await (await fetch(new URL('./geometries.json',import.meta.url))).json(),...await (await fetch(new URL('./appearances.json',import.meta.url))).json()};
  const clock=createClock();
  for(const item of exhibits)examples[item.id]=exhibit(item.id);
  for(const item of studies)examples['clip-'+item.id]=study(item.id);
  const selector=document.getElementById('fixture');for(const [key,example] of Object.entries(examples)){const option=document.createElement('option');option.value=key;option.textContent=example.metadata.name;selector.append(option);}
  session=createRenderSession({canvas,configuration});const motion=createLegacyMotion(configuration);
  function requestDraw(){if(!disposed&&!frame&&!document.hidden)frame=requestAnimationFrame(render);}
  function render(now){
    frame=0;if(disposed||document.hidden)return;
    if(configuration.animation.tracks.length){
      session.draw({time:clock.tick(last?(now-last)/1000:0)});last=now;
      status.textContent=configuration.metadata.name+' · '+clock.time.toFixed(2)+' s';
      if(clock.playing)requestDraw();
      return;
    }
    const moving=motion.rotation.step(last?Math.min((now-last)/1000,.05):1/60,{motion:configuration.interaction.motion&&!reduced.matches,turntable:configuration.interaction.turntable,speed:configuration.interaction.speed});last=now;
    session.draw({orientation:motion.rotation.current.toArray()});
    const s=session.diagnostics;status.textContent=`${s.triangles.toLocaleString()} triangles · Three.js r187 · ${moving?'Motion active':'Idle · configuration reconstructed'}${reduced.matches?' · Reduced motion':''}`;
    if(moving)requestDraw();
  }
  listen(selector,'change',()=>{try{configuration=cloneConfiguration(selector.value==='legacy'?legacy:examples[selector.value]);session.update(configuration);motion.reset(configuration.sculpture.transform.quaternion);clock.configure(configuration.animation,true,!reduced.matches);
    const authored=configuration.animation.tracks.length>0;
    animate.disabled=!authored&&reduced.matches;animate.checked=authored?clock.playing:configuration.interaction.turntable;
    document.querySelector('label[for=animate]').textContent=authored?'Play animation':'Inspect 360°';
    canvas.setAttribute('aria-label',configuration.metadata.name+' reconstructed from complete configuration');document.getElementById('fallback').hidden=selector.value!=='legacy';requestDraw();}catch(error){status.textContent=error.message;}});
  if(examples[location.hash.slice(1)]){selector.value=location.hash.slice(1);selector.dispatchEvent(new Event('change'));}
  const resize=()=>{session.resize(Math.max(1,viewport.clientWidth),Math.max(1,viewport.clientHeight),devicePixelRatio);requestDraw();};
  observer=new ResizeObserver(resize);observer.observe(viewport);
  if(!configuration.animation.tracks.length)animate.checked=configuration.interaction.turntable;
  listen(animate,'change',()=>{if(configuration.animation.tracks.length){if(animate.checked)clock.play();else clock.pause();requestDraw();return;}configuration=cloneConfiguration(configuration);configuration.interaction.turntable=animate.checked;configuration.interaction.motion=true;session.update(configuration);requestDraw();});
  const mediaChanged=()=>{if(configuration.animation.tracks.length){if(reduced.matches){clock.pause();animate.checked=false;}requestDraw();return;}animate.disabled=reduced.matches;if(reduced.matches){animate.checked=false;configuration=cloneConfiguration(configuration);configuration.interaction.turntable=false;configuration.interaction.motion=false;session.update(configuration);motion.rotation.freeze();}requestDraw();};
  listen(reduced,'change',mediaChanged);listen(document,'visibilitychange',()=>{cancelAnimationFrame(frame);frame=0;last=0;if(!document.hidden)requestDraw();});
  listen(canvas,'webglcontextlost',event=>{event.preventDefault();dispose();viewport.classList.remove('ready');status.textContent='Graphics context unavailable. Showing the saved sculpture.';animate.disabled=true;});
  listen(window,'pagehide',dispose);mediaChanged();viewport.classList.add('ready');resize();
}catch(error){dispose();status.textContent=`Runtime unavailable: ${error.message}. Showing the saved sculpture.`;animate.disabled=true;}
