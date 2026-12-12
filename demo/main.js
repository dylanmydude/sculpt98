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
  const selector=document.getElementById('fixture');for(const [key,example] of Object.entries(examples)){const option=document.createElement('option');option.value=key;option.textContent=example.metadata.name;selector.append(option);}
  session=createRenderSession({canvas,configuration});const motion=createLegacyMotion(configuration);
  function requestDraw(){if(!disposed&&!frame&&!document.hidden)frame=requestAnimationFrame(render);}
  function render(now){
    frame=0;if(disposed||document.hidden)return;
    const moving=motion.rotation.step(last?Math.min((now-last)/1000,.05):1/60,{motion:configuration.interaction.motion&&!reduced.matches,turntable:configuration.interaction.turntable,speed:configuration.interaction.speed});last=now;
    session.draw({orientation:motion.rotation.current.toArray()});
    const s=session.diagnostics;status.textContent=`${s.triangles.toLocaleString()} triangles · Three.js r187 · ${moving?'Motion active':'Idle · configuration reconstructed'}${reduced.matches?' · Reduced motion':''}`;
    if(moving)requestDraw();
  }
  listen(selector,'change',()=>{try{configuration=cloneConfiguration(selector.value==='legacy'?legacy:examples[selector.value]);session.update(configuration);motion.reset(configuration.sculpture.transform.quaternion);animate.checked=configuration.interaction.turntable;canvas.setAttribute('aria-label',configuration.metadata.name+' reconstructed from complete configuration');document.getElementById('fallback').hidden=selector.value!=='legacy';requestDraw();}catch(error){status.textContent=error.message;}});
  const resize=()=>{session.resize(Math.max(1,viewport.clientWidth),Math.max(1,viewport.clientHeight),devicePixelRatio);requestDraw();};
  observer=new ResizeObserver(resize);observer.observe(viewport);
  animate.checked=configuration.interaction.turntable;
  listen(animate,'change',()=>{configuration=cloneConfiguration(configuration);configuration.interaction.turntable=animate.checked;configuration.interaction.motion=true;session.update(configuration);requestDraw();});
  const mediaChanged=()=>{animate.disabled=reduced.matches;if(reduced.matches){animate.checked=false;configuration=cloneConfiguration(configuration);configuration.interaction.turntable=false;configuration.interaction.motion=false;session.update(configuration);motion.rotation.freeze();}requestDraw();};
  listen(reduced,'change',mediaChanged);listen(document,'visibilitychange',()=>{cancelAnimationFrame(frame);frame=0;last=0;if(!document.hidden)requestDraw();});
  listen(canvas,'webglcontextlost',event=>{event.preventDefault();dispose();viewport.classList.remove('ready');status.textContent='Graphics context unavailable. Showing the saved sculpture.';animate.disabled=true;});
  listen(window,'pagehide',dispose);mediaChanged();viewport.classList.add('ready');resize();
}catch(error){dispose();status.textContent=`Runtime unavailable: ${error.message}. Showing the saved sculpture.`;animate.disabled=true;}
