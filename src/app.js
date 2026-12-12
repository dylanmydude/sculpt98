import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {buildRibbon,VARIATIONS} from './geometry.js';
import {createStudio,createPearlMaterial} from './studio.js';
import {CONTROL_GROUPS,CONTROLS,DEFAULTS,SHAPE_KEYS,SHAPE_PRESETS,MATERIAL_PRESETS} from './settings.js';
import {RibbonRotation} from './rotation.js';
import {createCaptureStore} from './captures.js';

const $=id=>document.getElementById(id);
const config={...DEFAULTS};
const captureStore=createCaptureStore();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const viewport=$('viewport'),canvas=$('scene');
let renderer,composer,bloom,scene,camera,mesh,studio,pearl,resizeObserver;
let frame=0,lastTime=0,turntable=false,capturing=false,geometryDirty=false,disposed=false;
let variation='aperture',scrollProgress=0,pointerX=0,pointerY=0,frames=0,cpuSum=0,gpuSum=0,gpuSamples=0,pendingQuery=null,queryActive=false,gpuExt;
let dragPointer=null,dragX=0,dragY=0;
const rotation=new RibbonRotation(VARIATIONS.aperture.pose);
const viewEuler=new THREE.Euler();
const events=new AbortController();
const listen=(element,event,callback,options={})=>element.addEventListener(event,callback,{...options,signal:events.signal});
$('motion').checked=!reduced.matches;
const controlSpecs=new Map(CONTROLS.map(control=>[control[0],control]));

for(const [group,controls] of Object.entries(CONTROL_GROUPS))for(const [key,label,min,max,step,value,hint] of controls){
  const wrapper=document.createElement('div'),name=document.createElement('label'),output=document.createElement('output');
  const input=document.createElement('input'),number=document.createElement('input');
  wrapper.className='control-row';name.htmlFor=key;name.textContent=label;output.id=key+'-value';
  input.id=key;input.type='range';input.className='has-box-indicator';
  number.id=key+'-number';number.type='number';number.setAttribute('aria-label',label+' value');
  for(const element of [input,number]){element.min=min;element.max=max;element.step=step;element.value=value;}
  if(hint){wrapper.title=hint;input.setAttribute('aria-description',hint);number.setAttribute('aria-description',hint);}
  wrapper.append(name,number,input,output);$(group+'-controls').append(wrapper);
}
function updateLabels(){
  for(const [key,,, ,step] of CONTROLS){
    $(key).value=config[key];$(key+'-number').value=Number(config[key].toFixed(step>=1?0:2));
    $(key+'-value').value=config[key].toFixed(step>=1?0:2)+(key.startsWith('filmM')?' nm':key==='environmentRotation'?'°':'');
  }
  $('baseTint').value=config.baseTint;
}
function motionEnabled(){return $('motion').checked&&!reduced.matches;}
function syncSelection(){for(const button of document.querySelectorAll('[data-shape]'))button.setAttribute('aria-pressed',String(button.dataset.shape===variation));}
function setVariation(name,reset=true){
  finishDrag();
  variation=name;$('variation').value=name;
  const spec=VARIATIONS[name];
  if(reset){config.width=spec.width;config.twist=spec.twist;updateLabels();}
  $('sculpture-name').textContent=spec.name;$('shape-note').textContent=spec.note;
  $('poster').src=captureStore.url(name);
  syncSelection();
  geometryDirty=true;rotation.reset(spec.pose);pointerX=pointerY=0;
  requestDraw();
}
function requestDraw(){if(!disposed&&!frame&&!capturing&&!document.hidden)frame=requestAnimationFrame(render);}
function fitCamera(){
  const distance=Math.max(8.8,mesh.geometry.boundingSphere.radius*1.06/Math.sin(THREE.MathUtils.degToRad(camera.fov/2)));
  camera.position.z=distance/Math.min(1,camera.aspect);camera.updateProjectionMatrix();
}
function resize(){
  const w=viewport.clientWidth,h=viewport.clientHeight;
  const dpr=Math.min(devicePixelRatio,1.5,Math.sqrt(1400000/(w*h)));
  renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);composer.setPixelRatio(dpr);composer.setSize(w,h);
  camera.aspect=w/h;fitCamera();requestDraw();
}
function rebuild(){
  const geometry=buildRibbon({variation,...config});mesh.geometry.dispose();mesh.geometry=geometry;geometryDirty=false;fitCamera();
}
function updateMaterial(){
  pearl.update(config);studio.update(config);
  bloom.strength=config.bloom;bloom.threshold=config.bloomThreshold;bloom.enabled=config.bloom>0.001;
}
function draw(){renderer.info.reset();composer.render();}
function measureStart(){
  const gl=renderer.getContext();
  if(pendingQuery&&gl.getQueryParameter(pendingQuery,gl.QUERY_RESULT_AVAILABLE)){
    if(!gl.getParameter(gpuExt.GPU_DISJOINT_EXT)){gpuSum+=gl.getQueryParameter(pendingQuery,gl.QUERY_RESULT)/1e6;gpuSamples++;}
    gl.deleteQuery(pendingQuery);pendingQuery=null;
  }
  if(gpuExt&&!pendingQuery&&frames>8&&frames%12===0){pendingQuery=gl.createQuery();gl.beginQuery(gpuExt.TIME_ELAPSED_EXT,pendingQuery);queryActive=true;}
}
function measureEnd(){if(queryActive){renderer.getContext().endQuery(gpuExt.TIME_ELAPSED_EXT);queryActive=false;}}
function render(now){
  frame=0;if(disposed||document.hidden||capturing)return;
  if($('static').checked){viewport.classList.add('static');$('mode-label').textContent='STATIC PREVIEW';$('gesture').textContent='Saved view · Select a variation to compare';$('stats').textContent='Static image · GPU renderer idle';return;}
  viewport.classList.remove('static');
  const dt=lastTime?Math.min((now-lastTime)/1000,.05):1/60;lastTime=now;
  if(geometryDirty)rebuild();updateMaterial();
  const motion=motionEnabled();
  const moving=rotation.step(dt,{motion,turntable,speed:config.speed,pointerX,pointerY});
  mesh.quaternion.copy(rotation.current);
  measureStart();const start=performance.now();draw();if(frames>=8)cpuSum+=performance.now()-start;frames++;measureEnd();
  $('mode-label').textContent=rotation.dragging?'DRAGGING':motion?'LIVE 3D':'STILL 3D';
  $('gesture').textContent=rotation.dragging?'Drag to rotate · Scroll paused':motion?'Drag to rotate · Scroll to turn':'Drag or use arrow keys · No automatic motion';
  viewEuler.setFromQuaternion(rotation.current);
  $('stats').textContent=`${(mesh.geometry.index.count/3).toLocaleString()} triangles · DPR ${renderer.getPixelRatio().toFixed(2)}\nCPU ${frames>8?(cpuSum/(frames-8)).toFixed(2)+'ms':'—'} · GPU ${gpuSamples?(gpuSum/gpuSamples).toFixed(2)+'ms':'not sampled'} · ${renderer.info.render.calls} draw calls\nView ${Math.round(THREE.MathUtils.radToDeg(viewEuler.x))}° / ${Math.round(THREE.MathUtils.radToDeg(viewEuler.y))}° / ${Math.round(THREE.MathUtils.radToDeg(viewEuler.z))}°\n${rotation.dragging?'Dragging · scroll paused':moving?'Motion active':'Idle · rendering on interaction'}`;
  if(moving)requestDraw();
}
function updateScroll(){
  if(!matchMedia('(max-width: 820px)').matches)return;
  const bounds=document.querySelector('.playground').getBoundingClientRect();
  scrollProgress=THREE.MathUtils.clamp(-bounds.top/Math.max(1,document.querySelector('.playground').offsetHeight-innerHeight*.6),0,1);
  rotation.scroll(scrollProgress,config.speed,motionEnabled());
  $('progress').textContent=Math.round(scrollProgress*100)+'%';$('progress-bar').style.width=scrollProgress*100+'%';requestDraw();
}
function wheelViewport(event){
  if(!motionEnabled()||$('static').checked||rotation.dragging)return;
  event.preventDefault();
  scrollProgress=THREE.MathUtils.clamp(scrollProgress+event.deltaY*.0008,0,1);
  rotation.scroll(scrollProgress,config.speed,true);
  $('progress').textContent=Math.round(scrollProgress*100)+'%';$('progress-bar').style.width=scrollProgress*100+'%';requestDraw();
}
function reset(){
  finishDrag();Object.assign(config,DEFAULTS);config.width=VARIATIONS[variation].width;config.twist=VARIATIONS[variation].twist;
  $('shapePreset').value='balanced';$('materialPreset').value='oil';updateLabels();geometryDirty=true;
  rotation.reset(VARIATIONS[variation].pose);pointerX=pointerY=0;turntable=false;$('turntable').setAttribute('aria-pressed','false');requestDraw();
}
function staticMode(){
  finishDrag();
  viewport.classList.toggle('static',$('static').checked);
  canvas.setAttribute('aria-hidden',String($('static').checked));
  canvas.tabIndex=$('static').checked?-1:0;
  for(const input of document.querySelectorAll('.sliders input,#baseTint,#shapePreset,#materialPreset'))input.disabled=$('static').checked;
  $('turntable').disabled=$('static').checked||reduced.matches;
  $('status').textContent=$('static').checked?'Saved view. Select a variation to compare its static image.':'Ready · Drag the viewport to rotate.';
  requestDraw();
}
async function captureViews(){
  if(capturing)return;capturing=true;cancelAnimationFrame(frame);frame=0;
  finishDrag();const previous={variation,config:{...config}};$('capture').disabled=true;
  const sheet=document.createElement('canvas');sheet.width=1800;sheet.height=740;const ctx=sheet.getContext('2d');
  ctx.fillStyle='#070810';ctx.fillRect(0,0,1800,740);
  renderer.setPixelRatio(1);composer.setPixelRatio(1);renderer.setSize(1024,1024,false);composer.setSize(1024,1024);camera.aspect=1;camera.position.z=8.8;camera.updateProjectionMatrix();
  try{
    let col=0;
    for(const [name,spec]of Object.entries(VARIATIONS)){
      $('status').textContent=`Saving ${spec.name}…`;
      variation=name;config.width=spec.width;config.twist=spec.twist;rebuild();updateMaterial();mesh.rotation.set(...spec.pose);draw();
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const savedURL=await captureStore.save(name,blob);
      const bitmap=await createImageBitmap(blob);ctx.drawImage(bitmap,col*600,0,600,600);bitmap.close();
      ctx.fillStyle='#e7e0f3';ctx.font='24px Arial';ctx.fillText(spec.name,col*600+32,650);
      ctx.fillStyle='#9791a9';ctx.font='16px Arial';ctx.fillText(spec.note,col*600+32,687,540);col++;
      document.querySelector(`[data-shape="${name}"] img`).src=savedURL;
    }
    const blob=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
    await captureStore.save('comparison',blob);
    $('status').textContent=captureStore.download?'Four PNG downloads requested. Allow multiple downloads if your browser asks.':'Three views and a comparison sheet saved in assets/captures/.';
  }finally{
    variation=previous.variation;Object.assign(config,previous.config);geometryDirty=true;updateLabels();$('poster').src=captureStore.url(variation);
    capturing=false;$('capture').disabled=false;lastTime=0;resize();requestDraw();
  }
}
function cleanup(){
  disposed=true;finishDrag();events.abort();cancelAnimationFrame(frame);resizeObserver?.disconnect();
  captureStore.dispose();
  if(pendingQuery)renderer?.getContext().deleteQuery(pendingQuery);
  mesh?.geometry.dispose();pearl?.dispose();studio?.dispose();
  if(composer){for(const pass of composer.passes)pass.dispose?.();composer.dispose();}
  renderer?.dispose();
}
function onReduced(){
  if(reduced.matches){finishDrag();rotation.freeze();$('motion').checked=false;turntable=false;$('turntable').setAttribute('aria-pressed','false');}
  $('motion').disabled=reduced.matches;$('turntable').disabled=reduced.matches||$('static').checked;requestDraw();
}
function finishDrag(){
  if(dragPointer===null)return;
  const pointer=dragPointer;dragPointer=null;rotation.end();pointerX=pointerY=0;viewport.classList.remove('dragging');
  if(canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
  requestDraw();
}
function startDrag(event){
  if(event.button!==0||!event.isPrimary||$('static').checked||capturing||dragPointer!==null)return;
  event.preventDefault();canvas.focus({preventScroll:true});dragPointer=event.pointerId;dragX=event.clientX;dragY=event.clientY;
  canvas.setPointerCapture(dragPointer);rotation.start();pointerX=pointerY=0;viewport.classList.add('dragging');requestDraw();
}
function movePointer(event){
  if(dragPointer!==null){
    if(event.pointerId!==dragPointer)return;
    rotation.drag(event.clientX-dragX,event.clientY-dragY);dragX=event.clientX;dragY=event.clientY;requestDraw();return;
  }
  if(event.pointerType==='touch'||!motionEnabled()||$('static').checked)return;
  const r=viewport.getBoundingClientRect();pointerX=(event.clientX-r.left)/r.width*2-1;pointerY=(event.clientY-r.top)/r.height*2-1;requestDraw();
}
try{
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=1.0;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.info.autoReset=false;
  scene=new THREE.Scene();scene.background=new THREE.Color('#070810');camera=new THREE.PerspectiveCamera(36,1,.1,100);camera.position.set(0,0,8.8);
  studio=createStudio(renderer,scene);pearl=createPearlMaterial();mesh=new THREE.Mesh(buildRibbon(config),pearl.material);scene.add(mesh);
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:Math.min(4,renderer.capabilities.maxSamples)});
  composer=new EffectComposer(renderer,target);composer.addPass(new RenderPass(scene,camera));
  bloom=new UnrealBloomPass(new THREE.Vector2(1,1),config.bloom,.55,1.1);composer.addPass(bloom);composer.addPass(new OutputPass());
  gpuExt=renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2');
  viewport.classList.add('ready');
  resizeObserver=new ResizeObserver(resize);resizeObserver.observe(viewport);
  function setControl(key,raw){
    const [, ,min,max,step]=controlSpecs.get(key);
    if(!Number.isFinite(raw))return;
    config[key]=Number(THREE.MathUtils.clamp(Math.round((raw-min)/step)*step+min,min,max).toFixed(3));
    // Keep a valid ordered film range even when the two sliders cross.
    if(key==='filmMin')config.filmMax=Math.max(config.filmMin,config.filmMax);
    if(key==='filmMax')config.filmMin=Math.min(config.filmMin,config.filmMax);
    if(SHAPE_KEYS.has(key)){geometryDirty=true;$('shapePreset').value='custom';}
    else if(key!=='speed')$('materialPreset').value='custom';
    updateLabels();requestDraw();
  }
  for(const [key] of CONTROLS){
    listen($(key),'input',()=>setControl(key,Number($(key).value)));
    listen($(key+'-number'),'change',()=>{
      const field=$(key+'-number');if(field.value===''){updateLabels();return;}
      setControl(key,Number(field.value));
    });
  }
  listen($('baseTint'),'input',()=>{config.baseTint=$('baseTint').value;$('materialPreset').value='custom';requestDraw();});
  listen($('shapePreset'),'change',()=>{Object.assign(config,SHAPE_PRESETS[$('shapePreset').value]);updateLabels();geometryDirty=true;requestDraw();});
  listen($('materialPreset'),'change',()=>{Object.assign(config,MATERIAL_PRESETS[$('materialPreset').value]);updateLabels();requestDraw();});
  listen($('variation'),'change',()=>setVariation($('variation').value));
  for(const button of document.querySelectorAll('[data-shape]'))listen(button,'click',()=>{setVariation(button.dataset.shape);$('viewport-panel').scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'nearest'});});
  for(const menu of document.querySelectorAll('.menu'))listen(menu,'toggle',()=>{if(menu.open)for(const other of document.querySelectorAll('.menu'))if(other!==menu)other.open=false;});
  for(const command of document.querySelectorAll('[data-menu-action]'))listen(command,'click',()=>{
    const target=$(command.dataset.menuAction);if(target)target.click();command.closest('.menu').open=false;
  });
  for(const link of document.querySelectorAll('.menu-popup a'))listen(link,'click',()=>{link.closest('.menu').open=false;});
  listen(document,'click',event=>{if(!event.target.closest('.menu'))for(const menu of document.querySelectorAll('.menu'))menu.open=false;});
  listen($('reset'),'click',reset);listen($('static'),'change',staticMode);
  listen($('motion'),'change',()=>{finishDrag();rotation.freeze();pointerX=pointerY=0;turntable=false;$('turntable').setAttribute('aria-pressed','false');requestDraw();});
  listen($('turntable'),'click',()=>{turntable=!turntable;$('turntable').setAttribute('aria-pressed',String(turntable));$('motion').checked=true;requestDraw();});
  listen($('capture'),'click',()=>captureViews().catch(error=>{$('status').textContent=error.message;}));
  listen(canvas,'pointerdown',startDrag);listen(canvas,'pointermove',movePointer);
  listen(viewport,'wheel',wheelViewport,{passive:false});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,event,e=>{if(e.pointerId===dragPointer)finishDrag();});
  listen(canvas,'pointerleave',()=>{if(dragPointer===null){pointerX=pointerY=0;requestDraw();}});
  listen(canvas,'keydown',e=>{
    const delta={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
    if(!delta||$('static').checked||dragPointer!==null)return;e.preventDefault();rotation.start();rotation.drag(...delta);rotation.end();pointerX=pointerY=0;requestDraw();
  });
  listen(window,'blur',finishDrag);listen(window,'scroll',updateScroll,{passive:true});
  listen(document,'visibilitychange',()=>{finishDrag();cancelAnimationFrame(frame);frame=0;lastTime=0;if(!document.hidden)requestDraw();});
  listen(canvas,'webglcontextlost',e=>{e.preventDefault();$('static').checked=true;staticMode();$('status').textContent='Graphics context unavailable. Showing the saved sculpture.';});
  listen(reduced,'change',onReduced);listen(window,'pagehide',cleanup,{once:true});
  onReduced();updateLabels();syncSelection();resize();updateScroll();
}catch(error){
  cleanup();viewport.classList.add('static');$('mode-label').textContent='STATIC PREVIEW';$('status').textContent='Live 3D is unavailable. Saved sculpture previews are shown.';$('stats').textContent=error.message;
  for(const control of document.querySelectorAll('.controls input,.controls button,.controls select'))control.disabled=true;
}
