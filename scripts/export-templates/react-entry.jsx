import React from 'react';
import {createRoot} from 'react-dom/client';
import {SculptureCanvas} from './Sculpture.jsx';
export {SculptureCanvas,SculpturePipeline} from './Sculpture.jsx';
export function mountReactSculpture(element,configuration,options={}){
 let player=null;
 const root=createRoot(element);
 root.render(<React.StrictMode><SculptureCanvas configuration={configuration} {...options} onReady={p=>{player=p;options.onReady?.(p);}}/></React.StrictMode>);
 return {get player(){return player;},dispose(){root.unmount();player=null;}};
}
