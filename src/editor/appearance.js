import {MATERIALS,FINISHES,ENVIRONMENTS,defaults} from '../appearance/descriptors.js';
import {selectMaterial,selectFinish,selectEnvironment,selectBackground,selectMode,appearanceRecipe} from '../configuration/appearance.js';
import {appearanceCapabilities} from '../appearance/capabilities.js';
export function mountAppearance(page,state,{listen,beforeAction,changed}){
 const win=page.defaultView,$=id=>page.getElementById(id);let signature='',events=new win.AbortController(),fields=[];
 const option=(value,label)=>{const o=page.createElement('option');o.value=value;o.textContent=label;return o;};
 $('material-family').append(option('legacy-film','Legacy film (original)'));for(const [type,d] of Object.entries(MATERIALS))$('material-family').append(option(type,d.label));
 for(const [type,d] of Object.entries(FINISHES))$('finish-family').append(option(type,d.label));
 $('environment-family').append(option('legacy-studio','Legacy coloured studio'));for(const [type,d] of Object.entries(ENVIRONMENTS))$('environment-family').append(option(type,d.label));
 const on=(node,type,fn)=>node.addEventListener(type,fn,{signal:events.signal}),get=(d,path)=>path.reduce((v,k)=>v[k],d);
 function fail(error){$('appearance-message').textContent=error.message;sync();}
 function action(fn){try{beforeAction();state.commit();fn();$('appearance-message').textContent='';changed();sync();}catch(e){fail(e);}}
 for(const [id,fn,label] of [['material-family',selectMaterial,'Material'],['finish-family',selectFinish,'Finish'],['environment-family',selectEnvironment,'Environment'],['background-type',selectBackground,'Background'],['render-mode',selectMode,'Render mode']])listen($(id),'change',()=>action(()=>state.replace(fn(state.document,$(id).value),label)));
 listen($('material-preset'),'change',()=>action(()=>state.replace(selectMaterial(state.document,state.document.sculpture.material.type,Number($('material-preset').value)),'Material preset')));
 listen($('brushed-aluminium'),'click',()=>action(()=>state.replace(appearanceRecipe(state.document,'brushed-aluminium'),'Brushed aluminium recipe')));
 function field(parent,key,descriptor,path,prefix){
  const row=page.createElement('div'),label=page.createElement('label'),input=page.createElement('input');row.className='control-row';input.id=prefix+'-'+key;label.htmlFor=input.id;label.textContent=descriptor.label;row.append(label,input);parent.append(row);
  const assign=value=>{state.edit(d=>{if(d.schemaVersion!=='1.2.0'){d.schemaVersion=d.runtimeVersion='1.2.0';}get(d,path.slice(0,-1))[path.at(-1)]=value;if(key==='filmMin')d.sculpture.material.params.filmMax=Math.max(value,d.sculpture.material.params.filmMax);if(key==='filmMax')d.sculpture.material.params.filmMin=Math.min(value,d.sculpture.material.params.filmMin);},descriptor.label);changed();};
  if(descriptor.format==='color'){input.type='color';fields.push([input,path]);on(input,'input',()=>{try{if(!state.inTransaction)state.begin(descriptor.label);assign(input.value);}catch(e){fail(e);}});for(const event of ['change','blur'])on(input,event,()=>state.commit());return;}
  input.type='number';const range=page.createElement('input');range.type='range';range.id=input.id+'-range';range.setAttribute('aria-label',descriptor.label);range.className='has-box-indicator';row.append(range);
  for(const node of [input,range]){node.min=descriptor.min;node.max=descriptor.max;node.step=descriptor.step;fields.push([node,path]);}
  const update=node=>{try{if(node.value===''){node.value=get(state.document,path);return;}const raw=Number(node.value);if(!Number.isFinite(raw))return;assign(Number(Math.max(descriptor.min,Math.min(descriptor.max,descriptor.min+Math.round((raw-descriptor.min)/descriptor.step)*descriptor.step)).toFixed(6)));$('appearance-message').textContent='';sync();}catch(e){node.value=get(state.document,path);fail(e);}};
  on(range,'pointerdown',()=>state.begin(descriptor.label));on(range,'keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)&&!state.inTransaction)state.begin(descriptor.label);});on(range,'input',()=>update(range));for(const event of ['change','pointerup','keyup','blur'])on(range,event,e=>{if(e.key!=='Escape')state.commit();});on(range,'pointercancel',()=>{state.cancel();sync();changed();});
  for(const event of ['change','blur'])on(input,event,()=>update(input));on(input,'keydown',e=>{if(e.key==='Enter'){e.preventDefault();update(input);}if(e.key==='Escape'){input.value=get(state.document,path);e.preventDefault();}});
 }
 function build(){
  events.abort();events=new win.AbortController();fields=[];for(const id of ['material-controls','finish-controls','environment-controls','presentation-controls','background-controls'])$(id).replaceChildren();
  const d=state.document,m=d.sculpture.material,f=d.sculpture.finish,l=d.lighting;
  const group=(id,descriptors,path,prefix)=>{for(const [k,desc] of Object.entries(descriptors))field($(id),k,desc,[...path,k],prefix);};
  if(m.type!=='legacy-film')group('material-controls',MATERIALS[m.type].params,['sculpture','material','params'],'material');
  group('finish-controls',FINISHES[f.type].params,['sculpture','finish','params'],'finish');
  if(l.type!=='legacy-studio')group('environment-controls',ENVIRONMENTS[l.type].params,['lighting','params'],'environment');
  group('presentation-controls',{exposure:{label:'Exposure',min:.1,max:4,step:.05}},['render'],'render');
  const colour=label=>({format:'color',label});
  if(d.background.type==='solid')group('background-controls',{color:colour('Background colour')},['background'],'background');
  if(d.background.type==='gradient')group('background-controls',{top:colour('Gradient top'),bottom:colour('Gradient bottom')},['background'],'background');
  $('material-preset').replaceChildren();const item=MATERIALS[m.type];if(item){item.presets.forEach((p,i)=>$('material-preset').append(option(i,p.name)));const custom=option('custom','Custom');custom.disabled=true;$('material-preset').append(custom);}else $('material-preset').append(option('legacy','Use legacy recipe above'));
 }
 function sync(){const d=state.document,m=d.sculpture.material,f=d.sculpture.finish,l=d.lighting,next=JSON.stringify([m.type,f.type,l.type,d.background.type]);if(signature!==next){signature=next;build();}
  $('material-family').value=m.type;$('finish-family').value=f.type;$('environment-family').value=l.type;$('background-type').value=d.background.type;$('render-mode').value=d.render.mode;
  $('legacy-material-controls').hidden=m.type!=='legacy-film';$('material-preset').disabled=m.type==='legacy-film';
  if(MATERIALS[m.type]){const item=MATERIALS[m.type],i=item.presets.findIndex(p=>Object.entries({...defaults(item.params),...p.params}).every(([key,v])=>m.params[key]===v));$('material-preset').value=i<0?'custom':String(i);}
  for(const key of ['rim','environment','environmentRotation'])$(key).closest('.control-row').hidden=l.type!=='legacy-studio';
  for(const [input,path] of fields)if(page.activeElement!==input||input.type!=='number')input.value=get(d,path);
  const warnings=appearanceCapabilities(d).warnings;$('appearance-capability').textContent=warnings.join(' ');$('viewport').classList.toggle('transparent-background',d.background.type==='transparent');
 }
 const unsubscribe=state.subscribe(sync);sync();return {dispose(){unsubscribe();events.abort();}};
}
