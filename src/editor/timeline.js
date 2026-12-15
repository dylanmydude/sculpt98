import {Quaternion} from 'three';
import {recipe} from '../random/sampling.js';
import {presets,preset,authored,clearClip,makeTrack,retime,vertexClip} from '../animation/author.js';
import {createClock,targets,read,ROTATION,WEIGHT,sample,seamless,vertexFamilies} from '../animation/clip.js';
import {geometryCapabilities} from '../geometry/generate.js';

const markup=`
<summary>Animation <span id="anim-summary"></span></summary>
<div class="timeline-inner">
 <div class="timeline-row transport">
  <button id="anim-play">Play</button><button id="anim-restart">Restart</button>
  <button id="anim-prev" aria-label="Previous frame">◀</button>
  <input type="number" id="anim-frame" aria-label="Frame at 30 frames per second" min="0" step="1">
  <button id="anim-next" aria-label="Next frame">▶</button>
  <output id="anim-time"></output>
  <input id="anim-loop" type="checkbox"><label for="anim-loop">Loop</label>
  <input id="anim-auto" type="checkbox"><label for="anim-auto">Autoplay</label>
 </div>
 <div class="time-strip"><div id="anim-marks"></div><input type="range" min="0" step="any" id="anim-scrub" aria-label="Clip time in seconds"></div>
 <div class="timeline-row">
  <label for="anim-duration">Duration (s)</label><input type="number" min=".1" max="600" step="any" id="anim-duration">
  <label for="anim-rate">Speed ×</label><input type="number" min=".05" max="10" step="any" id="anim-rate">
  <span class="timeline-spacer"></span>
  <button data-tab="presets">Presets</button><button data-tab="keys">Keys</button><button data-tab="morph">Morph</button>
 </div>
 <div id="anim-presets" class="timeline-row sunken-panel">
  <select aria-label="Animation preset" id="anim-preset"></select>
  <label for="anim-strength">Intensity %</label><input type="number" id="anim-strength" min="1" max="100" value="100">
  <select id="anim-direction" aria-label="Direction"><option value="1">Forward</option><option value="-1">Reverse</option></select>
  <select id="anim-easing" aria-label="Preset easing"><option value="smooth">Smooth</option><option value="linear">Linear</option><option value="step">Step</option></select>
  <button id="anim-apply">Apply</button><button id="anim-clear">Clear tracks</button>
 </div>
 <div id="anim-keys" class="sunken-panel" hidden>
  <div class="timeline-row"><select id="anim-target" aria-label="Track or new parameter"></select>
  <select id="anim-interpolation" aria-label="Track interpolation"></select>
  <button id="anim-delete">Delete track</button></div>
  <div class="timeline-row">
   <select id="anim-key" aria-label="Select keyframe"></select>
   <label for="anim-at">Sec</label><input id="anim-at" type="number" min="0" step="any">
   <label for="anim-value">Value</label><input id="anim-value" type="text" aria-describedby="anim-note">
   <button id="anim-save">Set key</button><button id="anim-remove">Delete key</button><button id="anim-close">Match ends</button>
  </div>
 </div>
 <div id="anim-morph" class="timeline-row sunken-panel" hidden>
  <button id="anim-store">Store target</button><button id="anim-parameter">Parameter morph</button><button id="anim-vertex">Vertex morph</button>
  <span id="anim-stored"></span>
 </div>
 <div class="timeline-row"><span id="anim-note" role="status"></span><a href="demo/animation.html" target="_blank">Gallery</a></div>
</div>`;

export function mountTimeline(page,state,{listen,requestDraw,reduced,beforeAction,restore}){
  const panel=page.getElementById('timeline');
  panel.innerHTML=markup;
  const $=name=>page.getElementById('anim-'+name),clock=createClock();
  let tab='presets',stored,fields,track,field,selected=-1,unsub;
  const clip=()=>state.document.animation;
  const active=()=>clip().tracks.length>0;
  const note=text=>{$('note').textContent=text;};
  const option=(value,label)=>new page.defaultView.Option(label,value);
  for(const [key,label] of Object.entries(presets))$('preset').append(option(key,label));
  function showTime(){
    const a=clip(),time=clock.time;
    $('scrub').value=time;
    $('time').value=time.toFixed(2)+' / '+a.duration+' s';
    if(page.activeElement!==$('frame'))$('frame').value=Math.round(time*30);
    $('play').textContent=clock.playing?'Pause':'Play';
    $('summary').textContent=active()?a.tracks.length+(a.tracks.length===1?' track · ':' tracks · ')+(clock.playing?'Playing':'Paused')+(a.loop?(seamlessFlag?' · ends match':' · jump at loop'):''):'Presets · Keys · Morph';
  }
  let seamlessFlag=false;
  function loadKey(index=-1){
    selected=index;
    const k=track?.keyframes[index],time=k?.time??clock.time;
    $('key').value=String(index);
    $('at').value=time;
    $('value').value=String(k?.value??(track?sample(track,time):read(state.document,field.path)));
    $('remove').disabled=!k;
    $('save').textContent=k?'Update key':'Set key';
  }
  function refreshTrack(){
    field=fields.get($('target').value);
    track=clip().tracks.find(t=>t.target===field.path);
    $('interpolation').replaceChildren(...(field.path===ROTATION?['slerp']:['smooth','linear','step']).map(x=>option(x,x)));
    if(track)$('interpolation').value=track.interpolation;
    $('delete').disabled=$('close').disabled=!track;
    $('key').replaceChildren(option(-1,'At playhead'),...(track?.keyframes??[]).map((k,i)=>option(i,k.time.toFixed(3)+' s')));
    $('marks').replaceChildren();
    for(const k of track?.keyframes??[]){
      const mark=page.createElement('i');mark.style.left=k.time/clip().duration*100+'%';$('marks').append(mark);
    }
    loadKey();
  }
  function hint(){
    const family=state.document.sculpture.generator.type;
    if(tab==='keys')note((track?'Editing track. ':'Set a key to add a track. ')+(field.size===4?'Unit quaternion XYZW':field.size===3?'Comma-separated XYZ':'Range')+' · '+field.min+' to '+field.max);
    if(tab==='presets')note('Apply replaces tracks. Drag pauses playback. Frame numbers use 30 fps.'+(reduced.matches?' Reduced motion blocks autoplay.':''));
    const implicit=geometryCapabilities(state.document.sculpture.generator).implicit;
    $('store').disabled=$('parameter').disabled=$('vertex').disabled=!!implicit;
    if(tab==='morph')note(implicit?'Field changes can alter topology. Animate transforms, modifiers, lighting or optics instead.':'Store the end shape, edit the base, then choose a morph. '+(vertexFamilies.includes(family)?'Vertex mode requires matching grids and no modifiers.':'Vertex mode supports spheres, tori and rings only.'));
  }
  function sync(d,previous,event){
    const generated=event?.label==='Randomise All'||(!previous&&d.metadata.presetSource===recipe);
    const a=d.animation,reset=generated||!previous||event?.kind==='reset'||['Load preset','Import','Animation preset','Vertex morph','Parameter morph'].includes(event?.label);
    clock.configure(a,reset,!reduced.matches);
    if(reset&&!generated&&active())panel.open=true;
    seamlessFlag=seamless(a);
    $('scrub').max=$('at').max=$('duration').value=a.duration;
    $('frame').max=Math.ceil(a.duration*30);
    $('rate').value=a.rate;$('loop').checked=a.loop;$('auto').checked=a.autoplay;
    for(const key of ['play','restart','clear'])$(key).disabled=!active();
    const old=$('target').value;
    fields=targets(d);
    const paths=a.tracks.map(t=>t.target);
    $('target').replaceChildren(...[...paths,...[...fields.keys()].filter(k=>!paths.includes(k))].map(k=>option(k,(paths.includes(k)?'◆ ':'+ ')+fields.get(k).label)));
    if(!reset&&fields.has(old))$('target').value=old;
    refreshTrack();showTime();hint();
  }
  function change(label,fn){
    beforeAction();state.commit();
    const d=authored(state.document);
    state.replace(fn(d)??d,label);
  }
  function on(id,type,fn){
    listen($(id),type,()=>{
      try{fn();}
      catch(error){sync(state.document);note(error.message);}
    });
  }
  function seek(t){
    clock.seek(Math.max(0,t));showTime();loadKey();requestDraw();
  }
  function play(){
    if(page.getElementById('static').checked)page.getElementById('static').click();
    clock.play();showTime();requestDraw();
  }
  function pause(){
    if(clock.playing&&tab==='keys')loadKey();
    clock.pause();showTime();
  }
  on('play','click',()=>clock.playing?pause():play());
  on('restart','click',()=>{seek(0);play();});
  on('prev','click',()=>seek((Math.ceil(clock.time*30-1e-8)-1)/30));
  on('next','click',()=>seek((Math.floor(clock.time*30+1e-8)+1)/30));
  for(const id of ['frame','at','value'])on(id,'focus',()=>{if(clock.playing)pause();});
  on('frame','change',()=>{seek($('frame').valueAsNumber/30);$('frame').value=Math.round(clock.time*30);});
  on('frame','blur',showTime);
  on('scrub','input',()=>seek(Number($('scrub').value)));
  on('duration','change',()=>change('Duration',d=>retime(d,$('duration').valueAsNumber)));
  on('rate','change',()=>change('Playback speed',d=>{d.animation.rate=$('rate').valueAsNumber;}));
  for(const [id,key] of [['auto','autoplay'],['loop','loop']])on(id,'change',()=>change('Playback options',d=>{d.animation[key]=$(id).checked;}));
  for(const button of panel.querySelectorAll('[data-tab]'))listen(button,'click',()=>{
    tab=button.dataset.tab;
    for(const b of panel.querySelectorAll('[data-tab]')){
      b.setAttribute('aria-pressed',String(tab===b.dataset.tab));$(b.dataset.tab).hidden=tab!==b.dataset.tab;
    }
    if(tab==='keys'){pause();loadKey();}
    hint();
  });
  function presetOptions(){
    const spin=$('preset').value==='spin';
    $('strength').disabled=spin;$('easing').disabled=spin||$('preset').value==='orbit';
  }
  on('preset','change',presetOptions);presetOptions();
  on('apply','click',()=>{
    change('Animation preset',d=>preset(d,$('preset').value,{intensity:$('strength').disabled?1:$('strength').valueAsNumber/100,direction:Number($('direction').value),easing:$('easing').value}));
    restore();seek(0);if(!reduced.matches)play();
  });
  on('clear','click',()=>{change('Clear tracks',clearClip);restore();seek(0);});
  on('target','change',()=>{pause();refreshTrack();hint();});
  on('key','change',()=>{const i=Number($('key').value);if(i>=0)seek(track.keyframes[i].time);loadKey(i);});
  on('interpolation','change',()=>{if(track)change('Interpolation',d=>{d.animation.tracks.find(t=>t.id===track.id).interpolation=$('interpolation').value;});});
  function removeTrack(d){
    d.animation.tracks=d.animation.tracks.filter(t=>t.id!==track.id);
    if(track.target===WEIGHT)delete d.sculpture.morph;
  }
  on('delete','click',()=>change('Delete track',removeTrack));
  on('remove','click',()=>change('Delete key',d=>{
    const t=d.animation.tracks.find(t=>t.id===track.id);
    t.keyframes.splice(selected,1);if(!t.keyframes.length)removeTrack(d);
  }));
  on('save','click',()=>{
    pause();
    const time=$('at').valueAsNumber,values=$('value').value.trim().split(/[,\s]+/).map(x=>x===''?NaN:Number(x));
    if(values.length!==field.size||!values.every(Number.isFinite))throw new Error('Enter '+field.size+' numeric value(s).');
    const value=field.size===1?values[0]:values;
    change('Set key',d=>{
      const t=d.animation.tracks.find(t=>t.target===field.path)??makeTrack(d,field.path,$('interpolation').value,[]);
      const index=selected>=0?selected:t.keyframes.findIndex(k=>k.time===time);
      t.keyframes[index<0?t.keyframes.length:index]={time,value};
      t.keyframes.sort((a,b)=>a.time-b.time);
    });
    seek(time);loadKey(track.keyframes.findIndex(k=>k.time===time));
  });
  on('close','click',()=>change('Match loop ends',d=>{
    const keys=d.animation.tracks.find(t=>t.id===track.id).keyframes;
    if(keys.at(-1).time===d.animation.duration)keys.pop();
    keys.push({time:d.animation.duration,value:sample(track,0)});
  }));
  on('store','click',()=>{
    stored=state.document.sculpture.generator;
    $('stored').textContent='Target · '+stored.type;
    note('Adjust the base shape now. The target stays here until reload.');
  });
  for(const kind of ['vertex','parameter'])on(kind,'click',()=>{
    if(!stored)throw new Error('Store a target first.');
    const base=state.document.sculpture.generator;
    if(geometryCapabilities(base).topologySignature!==geometryCapabilities(stored).topologySignature||base.params.variation!==stored.params.variation)throw new Error('Family, variation, resolution, part count and topology must match.');
    change(kind==='vertex'?'Vertex morph':'Parameter morph',d=>{
      if(kind==='vertex')return vertexClip(d,stored);
      if(d.sculpture.morph)throw new Error('Delete the vertex track first.');
      let count=0;
      for(const [key,value] of Object.entries(stored.params)){
        const start=base.params[key];if(start===value)continue;
        const path='/sculpture/generator/params/'+key;
        if(d.animation.tracks.some(t=>t.target===path))throw new Error('Remove the existing '+key+' track first.');
        makeTrack(d,path,'smooth',[[0,start],[d.animation.duration/2,value],[d.animation.duration,start]]);count++;
      }
      if(!count)throw new Error('Change a shape parameter after storing the target.');
    });
    seek(0);if(!reduced.matches)play();
  });
  sync(state.document);unsub=state.subscribe(sync);
  panel.querySelector('[data-tab="presets"]').setAttribute('aria-pressed','true');
  return {clock,active,pause,seek,dispose:unsub,
    draw(session,dt,rotation){
      const wasPlaying=clock.playing,time=clock.tick(dt);
      if(wasPlaying&&!clock.playing&&tab==='keys')loadKey();
      session.draw({time,orientation:rotation.dragging?rotation.dragTarget.toArray():undefined});
      showTime();return clock.playing;
    },
    commit(rotation){
      const desired=rotation.dragTarget.clone();
      state.edit(d=>{
        const track=d.animation.tracks.find(t=>t.target===ROTATION);
        const current=track?sample(track,clock.time):d.sculpture.transform.quaternion;
        const delta=desired.multiply(new Quaternion().fromArray(current).invert());
        const rotate=q=>new Quaternion().fromArray(q).premultiply(delta).normalize().toArray();
        d.sculpture.transform.quaternion=rotate(d.sculpture.transform.quaternion);
        if(track)for(const k of track.keyframes)k.value=rotate(k.value);
      },'Rotate clip');
    }
  };
}
