import {AnimationMixer,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {study,studies} from '../demo/clips.js';
import {mountEditor} from '../src/editor/editor.js';
import {createRenderSession} from '../src/runtime/renderer.js';
import {createSculpture} from '../src/runtime/sculpture.js';
import {vertexClip,makeTrack} from '../src/animation/author.js';
import {createExportSnapshot,inspectExport} from '../src/exports/job.js';
import {exportMesh} from '../src/exports/mesh.js';
import {exportPNG} from '../src/exports/png.js';
import {exportCode,loadCatalog} from '../src/exports/code.js';
import {save} from './save-fixture.js';

const results=document.querySelector('#results'),report={checks:[],metrics:{},browser:navigator.userAgent};
const show=()=>results.textContent=JSON.stringify(report,null,2);
const record=name=>{report.checks.push(name);show();};
const assert=(v,m)=>{if(!v)throw new Error(m);};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const near=(a,b)=>assert(Math.abs(a-b)<.00001,a+' differs from '+b);
let editor,session;
function pixels(session){
  const gl=session.renderer.getContext(),data=new Uint8Array(192*192*4);
  gl.readPixels(0,0,192,192,gl.RGBA,gl.UNSIGNED_BYTE,data);return data;
}
try{
  const html=(await(await fetch('../index.html')).text()).replace('<head>','<head><base href="'+new URL('../',location.href)+'">').replace(/<script type="module" src="[^"]+"><\/script>/,'');
  const frame=document.createElement('iframe'),ready=new Promise(r=>frame.onload=r);
  frame.srcdoc=html;frame.style.cssText='width:1120px;height:700px';document.body.append(frame);await ready;
  const page=frame.contentDocument,win=frame.contentWindow,$=id=>page.getElementById(id);
  const change=(id,value,type='change')=>{$(id).value=value;$(id).dispatchEvent(new win.Event(type,{bubbles:true}));};
  const reduced=new EventTarget();reduced.matches=true;
  let pending,hidden=false;
  const draw=t=>{const cb=pending;pending=null;cb?.(t);};
  editor=mountEditor(page,{persistence:false,reducedMotion:reduced,isHidden:()=>hidden,requestFrame:cb=>{pending=cb;return 1;},cancelFrame:()=>pending=null});
  const {state,timeline}=editor;
  $('timeline').open=true;
  change('anim-preset','orbit');$('anim-apply').click();draw(100);
  assert(!pending&&!timeline.clock.playing&&state.history.undo===1,'Reduced motion blocks autoplay');
  $('anim-play').click();draw(200);draw(1200);near(timeline.clock.time,1);
  hidden=true;page.dispatchEvent(new win.Event('visibilitychange'));assert(!pending,'Hidden idle');
  hidden=false;page.dispatchEvent(new win.Event('visibilitychange'));draw(12000);near(timeline.clock.time,1);
  $('anim-frame').focus();assert(!timeline.clock.playing,'Frame editing pauses playback');
  change('anim-frame',30);$('anim-frame').blur();
  $('anim-next').click();near(timeline.clock.time,31/30);
  change('anim-scrub',3,'input');draw(12500);assert(!pending&&state.history.undo===1,'Seek is idle, no history');
  $('anim-play').click();draw(13000);draw(14000);
  const old=editor.session.sculpture.object.quaternion.clone();
  $('scene').dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowRight'}));$('scene').dispatchEvent(new win.KeyboardEvent('keyup',{key:'ArrowRight'}));draw(14200);
  assert(!timeline.clock.playing&&state.history.undo===2,'Manual pauses playback');
  const manual=editor.session.sculpture.object.quaternion.clone();near(old.angleTo(manual),.072);
  $('anim-play').click();draw(14400);near(manual.angleTo(editor.session.sculpture.object.quaternion),0);
  reduced.dispatchEvent(new Event('change'));draw(14500);assert(!pending,'Reduced motion cancels playback');
  $('undo').click();draw(15000);near(old.angleTo(editor.session.sculpture.object.quaternion),0);
  record('Manual pause, resume without jump, reduced motion, hidden clock, seek, demand idle and undo');
  page.querySelector('[data-tab=keys]').click();
  change('anim-target','/render/exposure');change('anim-at',0);$('anim-value').value=1;$('anim-save').click();
  change('anim-scrub',5,'input');$('anim-value').value=2;$('anim-save').click();$('anim-close').click();
  assert(state.document.animation.tracks[1].keyframes.length===3,'add keys and close loop');
  change('anim-key',1);$('anim-value').value='1.6';$('anim-save').click();draw(15100);near(editor.session.renderer.toneMappingExposure,1.6);
  $('anim-remove').click();assert(state.document.animation.tracks[1].keyframes.length===2,'remove key');
  $('anim-delete').click();assert(state.document.animation.tracks.length===1,'remove track');
  change('anim-duration',20);near(state.document.animation.tracks[0].keyframes.at(-1).time,20);
  change('anim-duration',10);change('anim-rate',2);near(state.document.animation.rate,2);
  $('anim-clear').click();change('geometry-family','sphere');
  page.querySelector('[data-tab=morph]').click();$('anim-store').click();change('geometry-params-y',1.5);$('anim-parameter').click();
  assert(state.document.animation.tracks[0]?.target==='/sculpture/generator/params/y','create parameter morph');
  $('anim-vertex').click();assert(!state.document.sculpture.morph&&$('anim-note').textContent.includes('Remove shape'),'Reject overlapping morph');
  $('anim-clear').click();$('anim-vertex').click();
  assert(state.document.sculpture.morph,'create vertex morph');
  change('anim-scrub',5,'input');draw(16000);near(editor.session.sculpture.object.morphTargetInfluences[0],1);
  $('export-open').click();change('export-target','png');near(Number($('export-time').value),5);
  $('export-dialog').close();
  for(const width of [390,768,1120]){
    frame.style.width=width+'px';await wait(60);
    for(const tab of ['presets','keys','morph']){
      page.querySelector('[data-tab='+tab+']').click();
      for(const el of [$('timeline'),page.querySelector('.timeline-inner'),page.documentElement])
        assert(el.scrollWidth<=el.clientWidth+2,'overflow '+tab+' at '+width+' on '+el.tagName+' '+el.className);
    }
  }
  record('Key creation, retiming, interpolation, deletion, morph authoring, PNG playhead transfer and responsive layout');
  const animated=study('orbit');
  makeTrack(animated,'/lighting/params/rotation','smooth',[[0,0],[4.5,2],[9,0]]);
  makeTrack(animated,'/sculpture/material/params/roughness','linear',[[0,.1],[4.5,.45],[9,.1]]);
  animated.animation.rate=1.5;
  state.replace(animated,'Import');draw(17000);
  editor.session.resize(192,192,1);
  session=createRenderSession({canvas:document.createElement('canvas'),configuration:animated});session.resize(192,192,1);
  const expected={};
  for(const time of [6,0,2,4]){
    timeline.seek(time);draw(18000);session.draw({time});
    const reference=pixels(session),actual=pixels(editor.session);
    assert(actual.every((v,i)=>v===reference[i]),'Editor versus standalone at '+time);
    expected[time]=actual;
  }
  editor.dispose();frame.remove();record('Editor and standalone exact pixels at four out-of-order times');
  const catalog=await loadCatalog();
  for(const target of ['three','react','component','single-html','html']){
    const exported=await exportCode(createExportSnapshot(animated,{target}),{catalog});
    await save('m6-'+target,exported);
  }
  record('Five animated code packages generated for independent verification');
  for(const time of [0,4]){
    const result=await exportPNG(createExportSnapshot(animated,{target:'png',width:192,height:192,time}));
    const image=await createImageBitmap(result.image),canvas=document.createElement('canvas');
    canvas.width=canvas.height=192;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);image.close();
    const data=ctx.getImageData(0,0,192,192).data;
    assert(data.every((v,i)=>v===expected[time][(191-Math.floor(i/768))*768+i%768]),'PNG sampled time '+time);
    await save('m6-png-'+time,result);
  }
  assert(expected[0].some((v,i)=>v!==expected[4][i]),'Distinct frames');
  record('Explicit PNG times match exact editor pixels');
  const ring=study('spin'),end=structuredClone(ring.sculpture.generator);
  end.params.tube=.175;end.params.radius=.72;
  const multi=vertexClip(ring,end);
  makeTrack(multi,'/sculpture/transform/scale','step',[[0,[1,1,1]],[2,[.8,1,.8]],[12,[1,1,1]]]);
  for(const [name,d] of Object.entries({mixed:animated,vertex:study('vertex'),rings:multi,hover:study('hover')})){
    for(const target of ['glb','gltf']){
      const opts={target,policy:'approximate'},pre=inspectExport(createExportSnapshot(d,opts));
      assert(!pre.allowed,'Strict consent gate');
      const input=createExportSnapshot(d,{...opts,acceptedLosses:pre.losses.map(e=>e.id)});
      const result=await exportMesh(input);
      await save('m6-'+name+'-'+target,result);
      const data=result.files['sculpture.'+target],loaded=await new GLTFLoader().parseAsync(target==='glb'?data.buffer:data,'');
      const scene=loaded.scene,clip=loaded.animations[0],mixer=new AnimationMixer(scene);
      assert(clip,'Expected mesh clip');near(clip.duration,d.animation.duration/d.animation.rate);
      const runtime=createSculpture(d),parts=[];scene.traverse(o=>{if(o.isMesh)parts.push(o);});
      mixer.clipAction(clip).play();
      for(const t of [.71,0,.21,.54,.1]){
        mixer.setTime(t*clip.duration);runtime.evaluate(t*d.animation.duration);
        const obj=runtime.object;
        near(parts[0].position.distanceTo(obj.position),0);near(parts[0].scale.distanceTo(obj.scale),0);
        near(Math.abs(parts[0].quaternion.dot(obj.quaternion)),1);
        if(d.sculpture.morph){
          assert(parts.length===runtime.diagnostics.parts,'all named parts');
          for(const [i,part] of parts.entries()){
            near(part.morphTargetInfluences[0],obj.morphTargetInfluences[0]);
            near(part.getVertexPosition(23,new Vector3()).distanceTo((i?obj.children[i-1]:obj).getVertexPosition(23,new Vector3())),0);
          }
        }
      }
      mixer.stopAllAction();mixer.uncacheRoot(scene);runtime.dispose();
      for(const p of parts){p.geometry.dispose();p.material.dispose();}
    }
    record('Decoded '+name+' GLB/glTF animation samples match the shared evaluator');
  }
  const wide=study('parameter');wide.sculpture.transform.scale=[2,2,2];
  session.update(wide);session.resize(192,192,1);
  const camera=session.camera.position.clone();
  session.draw({time:2.5});session.resize(192,192,1);
  near(session.camera.position.distanceTo(camera),0);
  record('Camera fit on resize is independent of the previous sample');
  for(const id of studies.map(x=>x.id)){
    const d=study(id);session.update(d);session.draw({time:0});
    const before=session.diagnostics,start=performance.now();
    for(let i=1;i<=12;i++)session.draw({time:i*d.animation.duration/16});
    const after=session.diagnostics;
    report.metrics[id]={meanSubmissionMs:(performance.now()-start)/12,builds:after.geometryBuilds-before.geometryBuilds,memory:after.memory};
    assert(after.memory.geometries<=before.memory.geometries+1&&after.memory.textures<=before.memory.textures+1,'resource growth '+id);
    assert(after.environmentBuilds===before.environmentBuilds,'studio reuse');
    if(!['twist','parameter'].includes(id))assert(after.geometryBuilds===before.geometryBuilds,'geometry reuse '+id);
  }
  record('Ten studies, resource bounds, geometry reuse, disposal and performance');
  report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}
finally{editor?.dispose();session?.dispose();show();}
