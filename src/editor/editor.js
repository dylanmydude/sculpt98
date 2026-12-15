import {mountMenu} from './popup.js';
import {mountColourPicker} from './colour.js';
import {meshJobs} from './mesh-jobs.js';
import {mountTimeline} from './timeline.js';
import {buildParts} from '../animation/morph.js';
import {mountExports} from './exports.js';
import {cloneConfiguration} from '../configuration/schema.js';
import {mountAppearance} from './appearance.js';
import {mountGeometry} from './geometry.js';
import {GEOMETRIES} from '../geometry/descriptors.js';
import {selectGeometry} from '../configuration/geometry.js';
import {CONTROL_GROUPS,CONTROLS,SHAPE_KEYS,DEFAULTS} from '../settings.js';
import {VARIATIONS} from '../variations.js';
import {createCaptureStore} from '../captures.js';
import {createEditorState} from './state.js';
import {mountDocuments} from './documents.js';
import {createDefaultConfiguration,legacySettings,patchLegacySettings,applyLegacyPreset,selectLegacyVariation,poseQuaternion} from '../configuration/legacy.js';
import {createRenderSession} from '../runtime/renderer.js';
import {createLegacyMotion} from '../runtime/motion.js';

/** DOM ownership stays here; renderer/sculpture modules never import this module. */
export function mountEditor(page,{reducedMotion,isHidden,requestFrame,cancelFrame,workers=!requestFrame,storage,persistence=true}={}){
  const win=page.defaultView,$=id=>page.getElementById(id);
  const reduced=reducedMotion??win.matchMedia('(prefers-reduced-motion: reduce)');
  const hidden=isHidden??(()=>page.hidden),raf=requestFrame??win.requestAnimationFrame.bind(win),caf=cancelFrame??win.cancelAnimationFrame.bind(win);
  const state=createEditorState(createDefaultConfiguration(),{prepare:prepareSession});
  const captureStore=createCaptureStore(page);
  const viewport=$('viewport');let canvas=$('scene'),canvasEvents,documents,geometryUI,appearanceUI,exportsUI,timeline,wheelTimer=0;
  const motion=createLegacyMotion(state.document),rotation=motion.rotation;
  let config=legacySettings(state.document),variation='aperture',session,resizeObserver;
  let frame=0,lastTime=0,capturing=false,dirty=false,disposed=false,graphicsLost=false;
  let scrollProgress=0,pointerX=0,pointerY=0,dragPointer=null,dragX=0,dragY=0;
  const events=new win.AbortController();
  const listen=(element,event,fn,options={})=>element.addEventListener(event,fn,{...options,signal:events.signal});
  const specs=new Map(CONTROLS.map(control=>[control[0],control]));
  const jobs=meshJobs(workers&&win.Worker,requestDraw);
  let installed=state.document.sculpture;
  const unsubscribe=state.subscribe(next=>{config=legacySettings(next);variation=next.sculpture.generator.params.variation??'aperture';dirty=true;requestDraw();});
  for(const [group,controls] of Object.entries(CONTROL_GROUPS))for(const [key,label,min,max,step,value,hint] of controls){
    const wrapper=page.createElement('div'),name=page.createElement('label'),output=page.createElement('output');
    const input=page.createElement('input'),number=page.createElement('input');
    wrapper.className='control-row';name.htmlFor=key;name.textContent=label;output.id=key+'-value';
    input.id=key;input.type='range';input.className='has-box-indicator';number.id=key+'-number';number.type='number';number.setAttribute('aria-label',label+' value');
    for(const element of [input,number]){element.min=min;element.max=max;element.step=step;element.value=value;}
    if(hint){wrapper.title=hint;input.setAttribute('aria-description',hint);number.setAttribute('aria-description',hint);}
    wrapper.append(name,number,input,output);$(group+'-controls').append(wrapper);
  }
  function updateLabels(){
    for(const [key,,,,step] of CONTROLS){$(key).value=config[key];$(key+'-number').value=Number(config[key].toFixed(step>=1?0:2));$(key+'-value').value=config[key].toFixed(step>=1?0:2)+(key.startsWith('filmM')?' nm':key==='environmentRotation'?'°':'');}
    const bound=!!state.document.animation.tracks.length;
    $('motion').disabled=bound||reduced.matches||graphicsLost;
    $('turntable').disabled=bound||reduced.matches||$('static').checked;
    $('motion').title=$('turntable').title=bound?'Clear animation tracks to use legacy motion':'';
    $('baseTint').value=config.baseTint;$('motion').checked=state.document.interaction.motion&&!reduced.matches;
    $('turntable').setAttribute('aria-pressed',String(!bound&&state.document.interaction.turntable&&!reduced.matches));syncMenus();
  }
  function syncSelection(){
    const type=state.document.sculpture.generator.type;
    $('capture').disabled=type!=='ribbon'||capturing||graphicsLost;
    if(type!=='ribbon'){$('sculpture-name').textContent=GEOMETRIES[type].label;$('library-position').textContent='LIBRARY';$('object-label').textContent=type.toUpperCase();canvas.setAttribute('aria-label',GEOMETRIES[type].label+' sculpture. Drag to rotate, or use arrow keys when focused.');$('poster').alt='No saved preview for this configuration';$('poster').removeAttribute('src');syncMenus();return;}
    const spec=VARIATIONS[variation],ordinal=String(Object.keys(VARIATIONS).indexOf(variation)+1).padStart(2,'0');
    $('variation').value=variation;$('sculpture-name').textContent=spec.name;$('shape-note').textContent=spec.note;
    $('library-position').textContent=ordinal+' / 03';$('object-label').textContent='RIBBON '+ordinal;
    $('poster').src=captureStore.url(variation);$('poster').alt=`${spec.name.slice(5)} ribbon sculpture. ${spec.note}`;
    canvas.setAttribute('aria-label',`${spec.name.slice(5)} ribbon sculpture. Drag to rotate, or use arrow keys when focused.`);
    for(const button of page.querySelectorAll('[data-shape]'))button.setAttribute('aria-pressed',String(button.dataset.shape===variation));
  }
  function syncMenus(){
    for(const command of page.querySelectorAll('[data-menu-action]')){
      const target=$(command.dataset.menuAction);command.disabled=target.disabled;
      if(target.type==='checkbox')command.setAttribute('aria-pressed',String(target.checked));
      else if(target.hasAttribute('aria-pressed'))command.setAttribute('aria-pressed',target.getAttribute('aria-pressed'));
    }
  }
  function motionEnabled(){return !timeline?.active()&&state.document.interaction.motion&&!reduced.matches;}
  function requestDraw(){if(!disposed&&!frame&&!capturing&&!hidden())frame=raf(render);}
  function applyPending(force=true){
    if(!dirty)return true;
    const build=jobs.prepare(state.document.sculpture,installed,force);
    if(build===null){$('mode-label').textContent='MESHING…';return false;}
    try{session.update(state.document,build);}
    catch(error){
      $('mode-label').textContent='MESH ERROR';$('geometry-message').textContent=error.message+' Reduce quality or undo the last edit.';
      if(force)throw error;
      return false;
    }
    installed=state.document.sculpture;dirty=false;return true;
  }
  function resize(){if(!session||disposed||capturing)return;applyPending(false);session.resize(Math.max(1,viewport.clientWidth),Math.max(1,viewport.clientHeight),win.devicePixelRatio);requestDraw();}
  function beginRotation(){
    if(timeline?.active()){
      timeline.pause();applyPending();
      session.sculpture.evaluate(timeline.clock.time);
      motion.reset(session.sculpture.object.quaternion.toArray());
    }
    rotation.start();
  }
  function commitOrientation(){if(timeline?.active())return timeline.commit(rotation);state.edit(d=>{d.sculpture.transform.quaternion=motion.orientation();},'Rotate');}
  function render(now){
    frame=0;if(disposed||hidden()||capturing)return;
    if($('static').checked){viewport.classList.add('static');$('mode-label').textContent='STATIC PREVIEW';$('gesture').textContent='Saved view · Select a variation to compare';$('stats').textContent='Static image · GPU renderer idle';return;}
    viewport.classList.remove('static');
    const elapsed=lastTime?Math.max(0,(now-lastTime)/1000):0,dt=lastTime?Math.min(elapsed,.05):1/60;lastTime=now;if(!applyPending(false))return;
    const enabled=motionEnabled(),animated=timeline.active(),moving=animated?timeline.draw(session,elapsed,rotation):rotation.step(dt,{motion:enabled,turntable:state.document.interaction.turntable&&!reduced.matches,speed:config.speed,pointerX,pointerY});
    if(!animated)session.draw({orientation:rotation.current.toArray()});
    $('mode-label').textContent=rotation.dragging?'DRAGGING':animated?(moving?'PLAYING':'PAUSED'):enabled?'LIVE 3D':'STILL 3D';
    $('gesture').textContent=rotation.dragging?'Drag to rotate · Scroll paused':animated?'Drag or use arrows to pause and rotate':enabled?'Drag to rotate · Scroll to turn':'Drag or use arrow keys · No automatic motion';
    const s=session.diagnostics;
    $('stats').textContent=`${s.triangles.toLocaleString()} triangles · DPR ${s.dpr.toFixed(2)}\nCPU ${s.cpuMs===null?'—':s.cpuMs.toFixed(2)+'ms'} · GPU ${s.gpuMs===null?'not sampled':s.gpuMs.toFixed(2)+'ms'} · ${s.drawCalls} draw calls\nView ${s.view.join('° / ')}°\n${rotation.dragging?'Dragging · scroll paused':moving?'Motion active':'Idle · rendering on interaction'}`;
    if(moving)requestDraw();
  }
  function setVariation(name){
    finishDrag();state.commit();
    try{state.replace(selectLegacyVariation(state.document,name),'Variation');}
    catch(error){$('status').textContent=error.message;syncSelection();return;}
    motion.reset(state.document.sculpture.transform.quaternion);pointerX=pointerY=0;updateLabels();syncSelection();requestDraw();}
  function updateScroll(){
    if(timeline?.active()||!win.matchMedia('(max-width: 820px)').matches)return;
    const playground=page.querySelector('.playground'),bounds=playground.getBoundingClientRect();
    scrollProgress=Math.max(0,Math.min(1,-bounds.top/Math.max(1,playground.offsetHeight-win.innerHeight*.6)));
    beginWheel();rotation.scroll(scrollProgress,config.speed,motionEnabled());commitOrientation();showProgress();
  }
  function showProgress(){$('progress').textContent=Math.round(scrollProgress*100)+'%';$('progress-bar').style.width=scrollProgress*100+'%';requestDraw();}
  function wheelViewport(event){
    if(!motionEnabled()||$('static').checked||rotation.dragging)return;
    event.preventDefault();beginWheel();scrollProgress=Math.max(0,Math.min(1,scrollProgress+event.deltaY*.0008));rotation.scroll(scrollProgress,config.speed,true);commitOrientation();showProgress();
  }
  function reset(){
    if(state.document.schemaVersion>='1.2.0'||state.document.sculpture.generator.type!=='ribbon'){state.commit();state.replace(selectGeometry(createDefaultConfiguration(),state.document.sculpture.generator.type),'Reset study');restoreDocumentView();return;}
    finishDrag();state.commit();state.edit(d=>{patchLegacySettings(d,{...DEFAULTS,width:VARIATIONS[variation].width,twist:VARIATIONS[variation].twist});d.sculpture.transform.quaternion=poseQuaternion(VARIATIONS[variation].pose);d.interaction.turntable=false;},'Reset study');
    $('shapePreset').value='balanced';$('materialPreset').value='oil';motion.reset(state.document.sculpture.transform.quaternion);pointerX=pointerY=0;updateLabels();requestDraw();
  }
  function staticMode(){
    timeline?.pause();
    if($('static').checked&&(state.document.schemaVersion>='1.2.0'||state.document.sculpture.generator.type!=='ribbon'||state.document.sculpture.modifiers.some(m=>m.enabled))&&!graphicsLost){applyPending();session.draw(timeline?.active()?{time:timeline.clock.time}:{orientation:rotation.current.toArray()});$('poster').src=canvas.toDataURL('image/png');$('poster').alt='Saved view of '+(GEOMETRIES[state.document.sculpture.generator.type]?.label??'Ribbon');}
    finishDrag();viewport.classList.toggle('static',$('static').checked);canvas.setAttribute('aria-hidden',String($('static').checked));canvas.tabIndex=$('static').checked?-1:0;
    for(const input of page.querySelectorAll('.sliders input,#baseTint,#shapePreset,#materialPreset'))input.disabled=$('static').checked;
    $('turntable').disabled=$('static').checked||reduced.matches||timeline?.active();
    $('status').textContent=$('static').checked?'Saved view. Select a variation to compare its static image.':'Ready · Drag the viewport to rotate.';syncMenus();requestDraw();
  }
  async function captureViews(){
    if(capturing||disposed)return;finishDrag();state.commit();timeline.pause();jobs.dispose();capturing=true;caf(frame);frame=0;$('capture').disabled=true;syncMenus();
    const previous=state.document,sheet=page.createElement('canvas');sheet.width=1800;sheet.height=740;const ctx=sheet.getContext('2d');ctx.fillStyle='#070810';ctx.fillRect(0,0,1800,740);
    try{
      session.resize(1024,1024,1);let col=0;
      for(const [name,spec] of Object.entries(VARIATIONS)){
        if(disposed)throw new Error('Capture cancelled');
        $('status').textContent=`Saving ${name}…`;
        const capture=selectLegacyVariation(previous,name);session.update(capture);session.draw(timeline.active()?{time:timeline.clock.time}:{});
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(disposed)throw new Error('Capture cancelled');
        const url=await captureStore.save(name,blob),bitmap=await win.createImageBitmap(blob);ctx.drawImage(bitmap,col*600,0,600,600);bitmap.close();
        ctx.fillStyle='#e7e0f3';ctx.font='24px Arial';ctx.fillText(spec.name,col*600+32,650);ctx.fillStyle='#9791a9';ctx.font='16px Arial';ctx.fillText(spec.note,col*600+32,687,540);col++;
        page.querySelector(`[data-shape="${name}"] img`).src=url;
      }
      const blob=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));if(disposed)throw new Error('Capture cancelled');await captureStore.save('comparison',blob);
      $('status').textContent=captureStore.download?'Four PNG downloads requested. Allow multiple downloads if your browser asks.':'Three views and a comparison sheet saved in assets/captures/.';
    }finally{
      capturing=false;if(!disposed){session.update(state.document);installed=state.document.sculpture;dirty=false;$('capture').disabled=false;syncSelection();syncMenus();lastTime=0;resize();}
    }
  }
  function dispose(){
    if(disposed)return;finishDrag();documents?.dispose();disposed=true;events.abort();canvasEvents?.abort();win.clearTimeout(wheelTimer);caf(frame);frame=0;resizeObserver?.disconnect();unsubscribe();geometryUI?.dispose();appearanceUI?.dispose();timeline?.dispose();exportsUI?.dispose();jobs.dispose();captureStore.dispose();session?.dispose();state.dispose();
  }
  function onReduced(){
    if(reduced.matches){timeline?.pause();finishDrag();rotation.freeze();pointerX=pointerY=0;}
    $('motion').disabled=reduced.matches||graphicsLost;$('turntable').disabled=reduced.matches||$('static').checked;updateLabels();requestDraw();
  }
  function finishDrag(cancel=false){
    if(dragPointer===null)return;const pointer=dragPointer;dragPointer=null;rotation.end();pointerX=pointerY=0;viewport.classList.remove('dragging');
    if(canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
    if(!disposed){if(cancel){state.cancel();motion.reset(state.document.sculpture.transform.quaternion);}else{commitOrientation();state.commit();}requestDraw();}
  }
  function startDrag(event){
    if(event.button!==0||!event.isPrimary||$('static').checked||capturing||dragPointer!==null)return;
    event.preventDefault();canvas.focus({preventScroll:true});state.begin('Rotate');dragPointer=event.pointerId;dragX=event.clientX;dragY=event.clientY;canvas.setPointerCapture(dragPointer);beginRotation();pointerX=pointerY=0;viewport.classList.add('dragging');requestDraw();
  }
  function movePointer(event){
    if(dragPointer!==null){if(event.pointerId!==dragPointer)return;rotation.drag(event.clientX-dragX,event.clientY-dragY);dragX=event.clientX;dragY=event.clientY;requestDraw();return;}
    if(event.pointerType==='touch'||!motionEnabled()||$('static').checked)return;const r=viewport.getBoundingClientRect();pointerX=(event.clientX-r.left)/r.width*2-1;pointerY=(event.clientY-r.top)/r.height*2-1;requestDraw();
  }

  function beginWheel(){if(!state.inTransaction)state.begin('Rotate');win.clearTimeout(wheelTimer);wheelTimer=win.setTimeout(()=>state.commit(),180);}
  function beforeDocumentAction(){if(capturing)throw new Error('Wait for the current capture to finish.');finishDrag();win.clearTimeout(wheelTimer);}
  function restoreDocumentView({restart=false}={}){
    if(restart)timeline.clock.configure(state.document.animation,true,!reduced.matches);
    if($('static').checked&&(state.document.schemaVersion>='1.2.0'||state.document.sculpture.generator.type!=='ribbon'||state.document.sculpture.modifiers.some(m=>m.enabled))&&!graphicsLost){$('static').checked=false;staticMode();}motion.reset(state.document.sculpture.transform.quaternion);pointerX=pointerY=0;scrollProgress=0;$('shapePreset').value='custom';$('materialPreset').value='custom';updateLabels();syncSelection();showProgress();requestDraw();}
  function bindCanvas(){
    canvasEvents?.abort();canvasEvents=new win.AbortController();
    const on=(event,fn)=>canvas.addEventListener(event,fn,{signal:canvasEvents.signal});
    on('pointerdown',startDrag);on('pointermove',movePointer);
    for(const event of ['pointerup','pointercancel','lostpointercapture'])on(event,e=>{if(e.pointerId===dragPointer)finishDrag(event==='pointercancel');});
    on('pointerleave',()=>{if(dragPointer===null){pointerX=pointerY=0;requestDraw();}});
    on('keydown',e=>{if(e.key==='Escape'&&dragPointer!==null){e.preventDefault();finishDrag(true);return;}const delta={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];if(!delta||$('static').checked||dragPointer!==null)return;e.preventDefault();if(!state.inTransaction)state.begin('Rotate');beginRotation();rotation.drag(...delta);rotation.end();pointerX=pointerY=0;commitOrientation();requestDraw();});
    on('keyup',()=>state.commit());on('blur',()=>state.commit());
    on('webglcontextlost',e=>{e.preventDefault();graphicsLost=true;
      for(const input of page.querySelectorAll('.random-tools input,.random-tools button'))input.disabled=true;
      $('static').checked=true;$('static').disabled=true;$('capture').disabled=true;$('motion').disabled=true;staticMode();$('status').textContent=$('poster').hasAttribute('src')?'Graphics context unavailable. Showing the saved sculpture.':'Graphics context unavailable. No saved preview for this sculpture. Reload to try again.';});
  }
  function prepareSession(next,previous){
    if(next.sculpture.morph&&JSON.stringify([next.sculpture.generator,next.sculpture.morph])!==JSON.stringify([previous.sculpture.generator,previous.sculpture.morph])){
      for(const p of buildParts(next.sculpture))p.geometry.dispose();
    }
    if(!session)return;
    const a=previous.render.quality,b=next.render.quality;
    if(a.antialias===b.antialias&&a.samples===b.samples)return;
    if(capturing)throw new Error('Wait for the current capture to finish.');
    const candidate=canvas.cloneNode(false);let replacement;
    try{replacement=createRenderSession({canvas:candidate,configuration:next});replacement.resize(Math.max(1,viewport.clientWidth),Math.max(1,viewport.clientHeight),win.devicePixelRatio);}
    catch(error){replacement?.dispose();throw error;}
    const old=session;canvasEvents?.abort();canvas.replaceWith(candidate);canvas=candidate;jobs.dispose();session=replacement;installed=next.sculpture;bindCanvas();old.dispose();
  }
  documents=mountDocuments(page,state,{listen,beforeAction:beforeDocumentAction,restored:restoreDocumentView,storage,persistence});
  geometryUI=mountGeometry(page,state,{listen,beforeAction:beforeDocumentAction,changed:()=>{if($('static').checked){$('static').checked=false;staticMode();}restoreDocumentView();}});
  appearanceUI=mountAppearance(page,state,{listen,beforeAction:beforeDocumentAction,changed:()=>{if($('static').checked){$('static').checked=false;staticMode();}restoreDocumentView();}});
  try{
    session=createRenderSession({canvas,configuration:state.document});installed=state.document.sculpture;viewport.classList.add('ready');resizeObserver=new win.ResizeObserver(resize);resizeObserver.observe(viewport);
    function setControl(key,raw){
      const [,,min,max,step]=specs.get(key);if(!Number.isFinite(raw))return;
      const value=Number(Math.max(min,Math.min(max,Math.round((raw-min)/step)*step+min)).toFixed(3));
      state.edit(d=>{
        const patch={[key]:value};if(key==='filmMin')patch.filmMax=Math.max(value,config.filmMax);if(key==='filmMax')patch.filmMin=Math.min(value,config.filmMin);patchLegacySettings(d,patch);
      },specs.get(key)[1]);
      if(SHAPE_KEYS.has(key))$('shapePreset').value='custom';else if(key!=='speed')$('materialPreset').value='custom';updateLabels();
    }
    function gesture(input,label){
      listen(input,'pointerdown',()=>{state.begin(label);});
      listen(input,'keydown',event=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(event.key)&&!state.inTransaction)state.begin(label);});
      listen(input,'keyup',event=>{if(event.key!=='Escape')state.commit();});
      listen(input,'change',()=>state.commit());listen(input,'blur',()=>state.commit());
      listen(input,'pointercancel',()=>{state.cancel();restoreDocumentView();});
    }
    for(const [key,label] of CONTROLS){
      gesture($(key),label);listen($(key),'input',()=>setControl(key,Number($(key).value)));
      const number=$(key+'-number'),commitNumber=()=>{number.value===''?updateLabels():setControl(key,Number(number.value));};
      listen(number,'change',commitNumber);listen(number,'blur',commitNumber);
      listen(number,'keydown',event=>{if(event.key==='Enter'){event.preventDefault();commitNumber();}else if(event.key==='Escape'){event.preventDefault();updateLabels();}});
    }
    gesture($('baseTint'),'Base tint');
    listen($('baseTint'),'input',()=>{state.edit(d=>patchLegacySettings(d,{baseTint:$('baseTint').value}),'Base tint');$('materialPreset').value='custom';});
    listen($('shapePreset'),'change',()=>{state.commit();state.replace(applyLegacyPreset(state.document,'shape',$('shapePreset').value),'Shape preset');updateLabels();});
    listen($('materialPreset'),'change',()=>{
      state.commit();
      try{state.replace(applyLegacyPreset(state.document,'material',$('materialPreset').value),'Material preset');}
      catch(error){$('materialPreset').value='custom';$('status').textContent=error.message;}
      updateLabels();
    });
    listen($('variation'),'change',()=>setVariation($('variation').value));
    for(const button of page.querySelectorAll('[data-shape]'))listen(button,'click',()=>{setVariation(button.dataset.shape);$('viewport-panel').scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'nearest'});});
    const picker=mountColourPicker(page,state,{listen,signal:events.signal,beforeAction:beforeDocumentAction,restore:restoreDocumentView});
    for(const menu of page.querySelectorAll('.menu'))mountMenu(page,menu,listen,events.signal);
    for(const command of page.querySelectorAll('[data-menu-action]'))listen(command,'click',()=>{const target=$(command.dataset.menuAction);if(!target.disabled)target.click();const menu=command.closest('.menu');menu.open=false;menu.querySelector('summary').focus();syncMenus();});
    for(const link of page.querySelectorAll('.menu-popup a'))listen(link,'click',()=>{link.closest('.menu').open=false;page.querySelector(link.getAttribute('href'))?.focus({preventScroll:true});});
    listen(page,'click',event=>{if(!event.target.closest('.menu'))for(const menu of page.querySelectorAll('.menu'))menu.open=false;});
    listen($('reset'),'click',reset);listen($('static'),'change',staticMode);
    listen($('motion'),'change',()=>{finishDrag();state.commit();rotation.freeze();pointerX=pointerY=0;state.edit(d=>{d.interaction.motion=$('motion').checked;d.interaction.turntable=false;d.sculpture.transform.quaternion=motion.orientation();});updateLabels();});
    listen($('turntable'),'click',()=>{state.commit();state.edit(d=>{d.interaction.turntable=!d.interaction.turntable;d.interaction.motion=true;});updateLabels();});
    listen($('capture'),'click',()=>captureViews().catch(error=>{if(!disposed)$('status').textContent=error.message;}));
    timeline=mountTimeline(page,state,{listen,reduced,requestDraw,beforeAction:beforeDocumentAction,restore:restoreDocumentView});
    state.subscribe((d,previous)=>{
      if(!!d.animation.tracks.length!==!!previous.animation.tracks.length){
        motion.reset(d.sculpture.transform.quaternion);pointerX=pointerY=0;updateLabels();
      }
    });
    exportsUI=mountExports(page,{listen,getTime:()=>timeline.clock.time,getConfiguration:()=>{beforeDocumentAction();state.commit();timeline.pause();applyPending();const snapshot=cloneConfiguration(state.document);if(!timeline.active())snapshot.sculpture.transform.quaternion=rotation.current.toArray();snapshot.camera.position=session.camera.position.toArray();snapshot.camera.framing='fixed';return snapshot;}});
    bindCanvas();listen(viewport,'wheel',wheelViewport,{passive:false});
    // Keep all preview gestures in one colour transaction until the picker closes.
    listen(win,'pointerup',()=>{if(!picker.open)state.commit();});
    listen(win,'blur',()=>{finishDrag();if(!picker.open)state.commit();});listen(win,'scroll',()=>{if(!picker.open)updateScroll();},{passive:true});
    listen(page,'visibilitychange',()=>{finishDrag();if(!picker.open)state.commit();documents.flush();caf(frame);frame=0;lastTime=0;timeline.clock.suspend();if(!hidden())requestDraw();});
    listen(reduced,'change',onReduced);listen(win,'pagehide',dispose,{once:true});
    onReduced();updateLabels();syncSelection();resize();
  }catch(error){
    dispose();viewport.classList.add('static');$('mode-label').textContent='STATIC PREVIEW';$('status').textContent='Live 3D is unavailable. Saved sculpture previews are shown.';$('stats').textContent=error.message;
    for(const control of page.querySelectorAll('input,button,select'))control.disabled=true;syncMenus();
  }
  return {state,documents,timeline,get session(){return session;},get diagnostics(){return {disposed,capturing,pendingFrame:!!frame,meshJobs:jobs.diagnostics,...session?.diagnostics};},dispose};
}
