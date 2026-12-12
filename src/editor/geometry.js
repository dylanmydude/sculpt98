import {GEOMETRIES,MODIFIERS,defaults} from '../geometry/descriptors.js';
import {selectGeometry,addModifier} from '../configuration/geometry.js';
/** Descriptor-driven controls; only this module knows DOM. Dynamic listeners have bounded lifetime. */
export function mountGeometry(page,state,{listen,beforeAction,changed}){
 const win=page.defaultView,$=id=>page.getElementById(id),family=$('geometry-family');let signature='',events=new win.AbortController(),fields=[];
 const option=(value,label)=>{const o=page.createElement('option');o.value=value;o.textContent=label;return o;};
 for(const category of ['Basic Shapes','Procedural Sculptures']){const group=page.createElement('optgroup');group.label=category;if(category==='Procedural Sculptures')group.append(option('ribbon','Ribbons'));for(const [key,d] of Object.entries(GEOMETRIES))if(d.category===category)group.append(option(key,d.label));family.append(group);}
 for(const [key,d] of Object.entries(MODIFIERS))$('modifier-type').append(option(key,d.label));
 function error(e){$('geometry-message').textContent=e.message;sync();}
 function action(fn){try{beforeAction();state.commit();fn();$('geometry-message').textContent='';changed();sync();}catch(e){error(e);}}
 listen(family,'change',()=>action(()=>state.replace(selectGeometry(state.document,family.value),'Geometry family')));
 listen($('geometry-preset'),'change',()=>action(()=>state.replace(selectGeometry(state.document,state.document.sculpture.generator.type,Number($('geometry-preset').value)),'Geometry preset')));
 listen($('modifier-add'),'click',()=>action(()=>state.replace(addModifier(state.document,$('modifier-type').value),'Add modifier')));
 listen($('library-presets'),'click',()=>$('preset-manager').click());
 const on=(node,type,fn)=>node.addEventListener(type,fn,{signal:events.signal});
 const get=(d,path)=>path.reduce((v,k)=>v[k],d);
 function field(parent,key,descriptor,path,prefix){
  const row=page.createElement('div'),label=page.createElement('label'),input=page.createElement(descriptor.enum?'select':'input');row.className='control-row';input.id=prefix+'-'+key;label.htmlFor=input.id;label.textContent=descriptor.label;row.append(label,input);parent.append(row);
  const assign=value=>{state.edit(d=>{const target=get(d,path.slice(0,-1));target[path.at(-1)]=value;},descriptor.label);$('geometry-message').textContent='';changed();};
  if(descriptor.enum){for(const value of descriptor.enum)input.append(option(value,String(value)));on(input,'change',()=>action(()=>assign(descriptor.enum.find(v=>String(v)===input.value))));fields.push([input,path]);return;}
  const range=page.createElement('input');input.type='number';range.type='range';range.id=input.id+'-range';range.setAttribute('aria-label',descriptor.label);range.className='has-box-indicator';row.append(range);
  for(const node of [input,range]){node.min=descriptor.min;node.max=descriptor.max;node.step=descriptor.step;fields.push([node,path]);}
  const update=node=>{try{if(node.value===''){node.value=get(state.document,path);sync();return;}const raw=Number(node.value);if(!Number.isFinite(raw))return;const value=Number(Math.max(descriptor.min,Math.min(descriptor.max,Math.round((raw-descriptor.min)/descriptor.step)*descriptor.step+descriptor.min)).toFixed(6));assign(value);node.value=get(state.document,path);sync();}catch(e){node.value=get(state.document,path);error(e);}};
  on(range,'pointerdown',()=>state.begin(descriptor.label));on(range,'keydown',e=>{if(e.key!=='Escape'&&!state.inTransaction)state.begin(descriptor.label);});on(range,'input',()=>update(range));
  for(const type of ['change','pointerup','keyup','blur'])on(range,type,e=>{if(e.key!=='Escape')state.commit();});on(range,'pointercancel',()=>{state.cancel();sync();changed();});
  on(input,'change',()=>update(input));on(input,'blur',()=>update(input));on(input,'keydown',e=>{if(e.key==='Enter'){e.preventDefault();update(input);}if(e.key==='Escape'){e.preventDefault();input.value=get(state.document,path);}});
 }
 function build(){events.abort();events=new win.AbortController();fields=[];$('family-controls').replaceChildren();$('modifier-stack').replaceChildren();const d=state.document,g=d.sculpture.generator,descriptor=GEOMETRIES[g.type];
  $('geometry-preset').replaceChildren();if(descriptor){descriptor.presets.forEach((p,i)=>$('geometry-preset').append(option(i,p.name)));const custom=option('custom','Custom');custom.disabled=true;$('geometry-preset').append(custom);for(const domain of ['params','resolution'])for(const [key,fieldDescriptor] of Object.entries(descriptor[domain]))field($('family-controls'),key,fieldDescriptor,['sculpture','generator',domain,key],'geometry-'+domain);}
  d.sculpture.modifiers.forEach((m,index)=>{
   const card=page.createElement('fieldset');card.className='modifier-card';const legend=page.createElement('legend');legend.textContent=`${index+1}. ${MODIFIERS[m.type].label}`;card.append(legend);
   const bar=page.createElement('div');bar.className='modifier-actions';const enabled=page.createElement('input');enabled.type='checkbox';enabled.id=m.id+'-enabled';enabled.checked=m.enabled;const label=page.createElement('label');label.htmlFor=enabled.id;label.textContent='Enabled';bar.append(enabled,label);on(enabled,'change',()=>action(()=>state.edit(d=>{d.sculpture.modifiers[index].enabled=enabled.checked;},'Toggle modifier')));
   const button=(text,title,fn,disabled=false)=>{const b=page.createElement('button');b.type='button';b.textContent=text;b.setAttribute('aria-label',title);b.disabled=disabled;on(b,'click',()=>action(()=>state.edit(fn,title)));bar.append(b);};
   button('↑',`Move ${m.id} up`,d=>{const a=d.sculpture.modifiers;[a[index-1],a[index]]=[a[index],a[index-1]];},index===0);
   button('↓',`Move ${m.id} down`,d=>{const a=d.sculpture.modifiers;[a[index],a[index+1]]=[a[index+1],a[index]];},index===d.sculpture.modifiers.length-1);
   button('Reset',`Reset ${m.id}`,d=>{d.sculpture.modifiers[index].params=defaults(MODIFIERS[m.type].params);});button('×',`Remove ${m.id}`,d=>{d.sculpture.modifiers.splice(index,1);});card.append(bar);
   if(g.type==='mobius'&&m.type==='inflate'){const warning=page.createElement('p');warning.textContent='Incompatible: Möbius has no outward normal. Keep disabled or remove.';card.append(warning);}
   for(const [key,descriptor] of Object.entries(MODIFIERS[m.type].params))field(card,key,descriptor,['sculpture','modifiers',index,'params',key],m.id);$('modifier-stack').append(card);
  });
 }
 function sync(){const d=state.document,g=d.sculpture.generator,next=JSON.stringify([g.type,d.sculpture.modifiers.map(m=>[m.id,m.type,m.enabled])]);if(next!==signature){const active=page.activeElement,activeId=active?.id,activeLabel=active?.getAttribute('aria-label'),inStack=$('modifier-stack').contains(active);signature=next;build();if(inStack){const target=(activeId&&$(activeId))||(activeLabel&&[...$('modifier-stack').querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===activeLabel));(target??$('modifier-add')).focus();}}family.value=g.type;const ribbon=g.type==='ribbon';$('family-controls').hidden=ribbon;$('geometry-preset-box').hidden=ribbon;$('shape-controls').hidden=!ribbon;$('shapePreset').closest('fieldset').hidden=!ribbon;$('ribbon-library').hidden=!ribbon;
  if(!ribbon){const descriptor=GEOMETRIES[g.type],match=descriptor.presets.findIndex(p=>JSON.stringify({...defaults(descriptor.params),...p.params})===JSON.stringify(g.params));$('geometry-preset').value=match<0?'custom':String(match);}
  for(const [input,path] of fields){if(page.activeElement!==input||input.type!=='number')input.value=get(d,path);}
  for(const m of d.sculpture.modifiers)$(m.id+'-enabled').checked=m.enabled;
  $('modifier-add').disabled=d.sculpture.modifiers.length>=8;$('modifier-count').textContent=`${d.sculpture.modifiers.length} / 8`;
  $('geometry-capability').textContent=ribbon?'Ribbon sweep · Closed surface':`${GEOMETRIES[g.type].capabilities.topology} · ${g.type==='rings'?g.params.count+' named parts':'UV mapped'} · Extreme shapes or modifiers can intersect.`;
 }
 const unsubscribe=state.subscribe(sync);sync();return {sync,dispose(){unsubscribe();events.abort();}};
}
