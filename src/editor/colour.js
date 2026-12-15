import {positionPopup} from './popup.js';

const clamp=value=>Math.max(0,Math.min(1,value));
const hex=rgb=>'#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('');
const channels=value=>value.slice(1).match(/../g).map(pair=>parseInt(pair,16));

function hsv(rgb,previousHue){
  const [r,g,b]=rgb, max=Math.max(...rgb), delta=max-Math.min(...rgb);
  const angle=max===r?(g-b):max===g?(b-r)+2*delta:(r-g)+4*delta;
  return [delta?(angle*60/delta+360)%360:previousHue,max?delta/max:0,max/255];
}
function rgb(h,s,v){
  return [5,3,1].map(offset=>{
    const k=(offset+h/60)%6;
    return Math.round(255*v*(1-s*clamp(Math.min(k,4-k))));
  });
}

// Retain the labelled colour inputs and their existing input/change bindings,
// including fields rebuilt by appearance.js. Only replace the browser popup.
export function mountColourPicker(page,state,{listen,signal,beforeAction,restore}){
  const win=page.defaultView, dialog=page.createElement('dialog');
  dialog.className='window colour-picker';
  dialog.setAttribute('aria-labelledby','colour-title');
  dialog.innerHTML=`<div class="title-bar"><span class="title-bar-text" id="colour-title"></span>
      <button type="button" aria-label="Cancel colour selection">×</button></div>
    <div class="colour-body">
      <div class="colour-plane" aria-hidden="true"><i></i></div>
      <label class="colour-hue">Hue <input type="range" min="0" max="359" autofocus></label>
      <div class="colour-values">
        <label>Hex<input type="text" maxlength="7" spellcheck="false" autocomplete="off"></label>
        ${['Red','Green','Blue'].map(name=>`<label>${name}<input type="number" min="0" max="255"></label>`).join('')}
      </div>
      <div class="colour-actions"><span aria-hidden="true"></span><button type="button" class="sample">Sample</button>
        <button type="button" class="accept">OK</button><button type="button" class="cancel">Cancel</button></div>
    </div>`;
  page.body.append(dialog);
  const find=selector=>dialog.querySelector(selector);
  const plane=find('.colour-plane'), hue=find('[type=range]'), code=find('[type=text]');
  const numbers=Array.from(dialog.querySelectorAll('[type=number]'));
  let trigger,original,h,s,v,stop,sampler,presets;
  function draw(value,editing){
    plane.style.backgroundColor='hsl('+h+' 100% 50%)';
    plane.firstElementChild.style.left=s*100+'%';
    plane.firstElementChild.style.top=(1-v)*100+'%';
    if(editing!==hue)hue.value=Math.round(h)%360;
    if(editing!==code)code.value=value;
    channels(value).forEach((n,i)=>{if(editing!==numbers[i])numbers[i].value=n;});
    find('.colour-actions span').style.background='linear-gradient(to right,'+original+' 50%,'+value+' 50%)';
    if(trigger.value!==value){
      trigger.value=value;
      trigger.dispatchEvent(new win.Event('input',{bubbles:true}));
    }
  }
  function setRGB(value,editing){
    [h,s,v]=hsv(channels(value),h);
    draw(value,editing);
  }
  function finish(accept){
    if(!dialog.open)return;
    sampler?.abort();
    stop();
    if(accept){
      if(trigger.value!==original)trigger.dispatchEvent(new win.Event('change',{bubbles:true}));
      state.commit();
    }else{
      trigger.value=original;
      const changed=state.cancel();
      if(changed){
        restore();
        for(const [node,value] of presets)node.value=value;
      }
    }
    dialog.close();
    trigger.focus({preventScroll:true});
    trigger=null;
  }
  listen(page,'click',event=>{
    const input=event.target;
    if(!input.matches?.('input[type=color]')||input.disabled||dialog.open)return;
    event.preventDefault();
    beforeAction();
    state.commit();
    trigger=input;
    original=input.value;
    presets=['shapePreset','materialPreset'].map(id=>{
      const node=page.getElementById(id);
      return [node,node.value];
    });
    h=0;
    const name=input.labels[0]?.textContent||'Colour';
    find('#colour-title').textContent=name;
    setRGB(original);
    dialog.showModal();
    dialog.scrollTop=0;
    stop=positionPopup(input,dialog);
    // Focus moves off the native input before starting the preview transaction.
    state.begin(name);
  });
  function point(event){
    const box=plane.getBoundingClientRect();
    s=clamp((event.clientX-box.left)/box.width);
    v=1-clamp((event.clientY-box.top)/box.height);
    draw(hex(rgb(h,s,v)));
  }
  listen(plane,'pointerdown',event=>{
    if(event.button!==0||!event.isPrimary)return;
    plane.setPointerCapture(event.pointerId);
    point(event);
  });
  listen(plane,'pointermove',event=>{if(plane.hasPointerCapture(event.pointerId))point(event);});
  listen(hue,'input',()=>{h=hue.valueAsNumber;draw(hex(rgb(h,s,v)),hue);});
  listen(code,'input',()=>{
    if(/^#?[a-f\d]{6}$/i.test(code.value))setRGB('#'+code.value.slice(-6).toLowerCase(),code);
  });
  numbers.forEach((node,index)=>listen(node,'input',()=>{
    if(!node.value||!node.validity.valid)return;
    const values=channels(trigger.value);
    values[index]=node.valueAsNumber;
    setRGB(hex(values),node);
  }));
  for(const node of [code,...numbers])listen(node,'blur',()=>{if(trigger)draw(trigger.value);});
  find('.sample').hidden=!win.EyeDropper;
  listen(find('.sample'),'click',async()=>{
    sampler=new win.AbortController();
    try{
      const result=await new win.EyeDropper().open({signal:sampler.signal});
      if(dialog.open)setRGB(result.sRGBHex);
    }catch(error){if(error.name!=='AbortError')find('.sample').hidden=true;}
  });
  listen(find('.accept'),'click',()=>finish(true));
  for(const button of dialog.querySelectorAll('.cancel,.title-bar button'))listen(button,'click',()=>finish(false));
  listen(dialog,'cancel',event=>{event.preventDefault();finish(false);});
  listen(dialog,'keydown',event=>{
    if(event.key==='Enter'&&event.target.tagName==='INPUT'){event.preventDefault();finish(true);}
  });
  listen(dialog,'click',event=>{
    const r=dialog.getBoundingClientRect();
    if(event.target===dialog&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom))finish(true);
  });
  signal.addEventListener('abort',()=>{sampler?.abort();stop?.();dialog.remove();},{once:true});
  return dialog;
}
