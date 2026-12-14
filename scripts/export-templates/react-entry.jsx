import React from 'react';
import {createRoot} from 'react-dom/client';
import {SculptureCanvas} from './Sculpture.jsx';
export {SculptureCanvas,SculpturePipeline} from './Sculpture.jsx';
export function mountReactSculpture(element,configuration,options={}){
 const root=createRoot(element);root.render(<React.StrictMode><SculptureCanvas configuration={configuration} {...options}/></React.StrictMode>);
 return {dispose(){root.unmount();}};
}
