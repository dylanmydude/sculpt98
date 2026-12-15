// Coordinates from getBoundingClientRect and fixed positioning share the layout
// viewport. The visual viewport can be smaller and offset (pinch zoom or keyboard).
export function positionPopup(anchor, panel) {
  const page=panel.ownerDocument, win=page.defaultView, viewport=win.visualViewport;
  const inset=6, gap=4;
  const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
  function place(){
    const left=(viewport?.offsetLeft??0)+inset, top=(viewport?.offsetTop??0)+inset;
    const right=left+Math.min(page.documentElement.clientWidth,viewport?.width??win.innerWidth)-2*inset;
    const bottom=top+Math.min(page.documentElement.clientHeight,viewport?.height??win.innerHeight)-2*inset;
    panel.style.maxWidth=Math.max(1,right-left)+'px';
    panel.style.maxHeight=Math.max(1,bottom-top)+'px';
    const a=anchor.getBoundingClientRect(), {width,height}=panel.getBoundingClientRect();
    const x=clamp(a.left,left,right-width), y=clamp(a.top,top,bottom-height);
    const positions=[
      [x,a.bottom+gap], [x,a.top-height-gap],
      [a.right+gap,y], [a.left-width-gap,y]
    ];
    // When no side fits, keep the entire panel accessible even if it overlaps.
    const [px,py]=positions.find(([u,v])=>u>=left && u+width<=right && v>=top && v+height<=bottom)
      ?? [x,clamp(a.bottom+gap,top,bottom-height)];
    panel.style.left=px+'px';
    panel.style.top=py+'px';
  }
  const events=new win.AbortController(), options={passive:true,signal:events.signal};
  const observer=new win.ResizeObserver(place);
  observer.observe(anchor);
  observer.observe(panel);
  win.addEventListener('scroll',place,{...options,capture:true});
  win.addEventListener('resize',place,options);
  viewport?.addEventListener('resize',place,options);
  viewport?.addEventListener('scroll',place,options);
  place();
  return ()=>{observer.disconnect();events.abort();};
}

export function mountMenu(page,menu,listen,signal){
  const anchor=menu.querySelector('summary'), panel=menu.querySelector('.menu-popup');
  // Keep details semantics and ownership for keyboard and command handling.
  if(panel.showPopover)panel.popover='manual';
  let stop;
  function hide(){
    stop?.();
    stop=null;
    panel.hidePopover?.();
  }
  listen(menu,'toggle',()=>{
    if(!menu.open){hide();return;}
    for(const other of page.querySelectorAll('.menu'))if(other!==menu)other.open=false;
    panel.showPopover?.();
    stop?.();
    stop=positionPopup(anchor,panel);
  });
  listen(menu,'keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();menu.open=false;anchor.focus();}
  });
  signal.addEventListener('abort',hide,{once:true});
}
