import {cloneConfiguration} from '../configuration/schema.js';

function freeze(value){if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
/** M1 atomic state boundary. History and persistence intentionally belong to M2. */
export function createEditorState(initial){
  let current=freeze(cloneConfiguration(initial)),revision=0,disposed=false;
  const listeners=new Set();
  return {
    get document(){return current;},get revision(){return revision;},
    replace(candidate){
      if(disposed)throw new Error('Editor state is disposed');
      const next=freeze(cloneConfiguration(candidate)),previous=current;
      current=next;revision++;for(const fn of listeners)fn(next,previous);return next;
    },
    edit(edit){const draft=cloneConfiguration(current);edit(draft);return this.replace(draft);},
    subscribe(fn){if(disposed)throw new Error('Editor state is disposed');listeners.add(fn);return ()=>listeners.delete(fn);},
    dispose(){disposed=true;listeners.clear();},
  };
}
