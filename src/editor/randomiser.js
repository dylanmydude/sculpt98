import {animationBindings,domains,randomiseAll} from '../random/studio.js';
import {validateSeed} from '../random/seed.js';

export function mountRandomiser(page,state,{listen,apply}){
  const $=id=>page.getElementById(id);
  const field=$('studio-seed'),group=$('studio-locks'),toggle=$('toggle-locks');
  const explicit=new Set(),boxes=new Map();
  const label=key=>key==='finish'?'Surface finish':key[0].toUpperCase()+key.slice(1);
  function syncLocks(){
    const bindings=explicit.has('animation')?animationBindings(state.document):new Set();
    let count=0;
    for(const [key,input] of boxes){
      const required=bindings.has(key);
      input.disabled=required||$('randomise-all').disabled;
      input.checked=required||explicit.has(key);
      input.nextElementSibling.title=required?'Required by locked animation. Unlock Animation first.':'Keep '+label(key).toLowerCase();
      if(input.checked)count++;
    }
    toggle.textContent='Locks ('+count+')';
  }
  for(const key of domains){
    const row=page.createElement('span'),input=page.createElement('input'),text=page.createElement('label');
    input.type='checkbox';input.id='lock-'+key;
    text.htmlFor=input.id;text.textContent=label(key);
    row.append(input,text);group.append(row);boxes.set(key,input);
    listen(input,'change',()=>{
      if(input.checked)explicit.add(key);else explicit.delete(key);
      syncLocks();
      const required=[...boxes].filter(([,box])=>box.disabled).map(([key])=>label(key));
      $('status').textContent=required.length?'Animation also keeps '+required.join(', ')+'.':
        (explicit.size?'Randomise All will keep '+[...explicit].map(label).join(', ')+'.':'All settings unlocked.');
    });
  }
  listen(toggle,'click',()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true')));
  function showSeed(d){
    field.value=d.random.seed;
    field.removeAttribute('aria-invalid');
    field.setCustomValidity('');
  }
  showSeed(state.document);syncLocks();
  function generate(replay){
    try{
      let seed;
      if(replay){
        if(!/^\d+$/.test(field.value.trim()))throw new Error('Enter a seed from 0 to 4294967295.');
        seed=validateSeed(Number(field.value));
      }else{
        seed=page.defaultView.crypto.getRandomValues(new Uint32Array(1))[0];
        if(seed===state.document.random.seed)seed=(seed+1)>>>0;
      }
      const next=randomiseAll(state.document,seed,explicit);
      apply(next,'Randomise All');
      showSeed(next);
      $('status').textContent=(replay?'Replayed ':'Generated ')+next.metadata.name+' · '+next.sculpture.material.type;
    }catch(error){
      $('status').textContent=error.message;
      if(replay&&/seed/i.test(error.message)){
        field.setAttribute('aria-invalid','true');field.setCustomValidity(error.message);
        field.reportValidity();
      }
    }
  }
  listen(field,'input',()=>{field.setCustomValidity('');field.removeAttribute('aria-invalid');});
  listen($('randomise-all'),'click',()=>generate(false));
  listen($('studio-replay'),'submit',event=>{event.preventDefault();generate(true);});
  const unsubscribe=state.subscribe((next,previous,event)=>{
    if(next.random.seed!==previous.random.seed||event.kind==='reset'||event.kind==='history-preview'||['Randomise All','Randomise','Import','Load preset'].includes(event.label))showSeed(next);
    if(event.kind==='reset')explicit.clear();
    if(explicit.has('animation')||event.kind==='reset')syncLocks();
    if(event.kind==='history-preview'&&event.label==='Randomise All')$('status').textContent='Restored '+next.metadata.name;
  });
  return ()=>{unsubscribe();for(const input of boxes.values())input.parentElement.remove();};
}
