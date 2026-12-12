import {cloneConfiguration,serializeConfiguration} from '../configuration/schema.js';

function freeze(value){if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
const size=value=>new TextEncoder().encode(JSON.stringify(value)).length;
/** Immutable document snapshots. Only committed transactions enter history/persistence. */
export function createEditorState(initial,{maxEntries=100,maxBytes=10*1024*1024,prepare=()=>{}}={}){
  let current=freeze(cloneConfiguration(initial)),revision=0,disposed=false,transaction=null;
  const listeners=new Set(),eventListeners=new Set(),past=[],future=[];
  const live=()=>{if(disposed)throw new Error('Editor state is disposed');};
  const same=(a,b)=>serializeConfiguration(a)===serializeConfiguration(b);
  const notify=(previous,kind,label)=>{const event={kind,label,committed:['commit','undo','redo','reset'].includes(kind)};if(['preview','history-preview','cancel','reset'].includes(kind))for(const fn of listeners)fn(current,previous,event);for(const fn of eventListeners)fn(current,previous,event);};
  function trim(){while(past.length+future.length>maxEntries||[...past,...future].reduce((n,e)=>n+e.bytes,0)>maxBytes){if(past.length)past.shift();else future.shift();}}
  function install(candidate,kind,label){const next=freeze(cloneConfiguration(candidate)),previous=current;if(same(next,current))return false;prepare(next,previous);current=next;revision++;notify(previous,kind,label);return true;}
  const api={
    get document(){return current;},get revision(){return revision;},get inTransaction(){return !!transaction;},
    get history(){return {undo:past.length,redo:future.length,undoLabel:past.at(-1)?.label??'',redoLabel:future.at(-1)?.label??'',bytes:[...past,...future].reduce((n,e)=>n+e.bytes,0)};},
    begin(label='Edit'){live();if(transaction)this.commit();transaction={before:current,label};notify(current,'begin',label);},
    commit(){live();if(!transaction)return false;const {before,label}=transaction;transaction=null;if(same(before,current)){notify(current,'settled',label);return false;}past.push({before,after:current,label,bytes:size(before)+size(current)});future.length=0;trim();notify(before,'commit',label);return true;},
    cancel(){live();if(!transaction)return false;const {before,label}=transaction;transaction=null;install(before,'cancel',label);notify(current,'settled',label);return true;},
    replace(candidate,label='Edit'){
      live();const next=cloneConfiguration(candidate);if(same(next,current))return current;
      const own=!transaction;if(own)this.begin(label);
      try{install(next,'preview',label);if(own)this.commit();}catch(error){if(own)transaction=null;throw error;}return current;
    },
    edit(edit,label='Edit'){const draft=cloneConfiguration(current);edit(draft);return this.replace(draft,label);},
    undo(){live();if(transaction){this.cancel();return true;}const entry=past.at(-1);if(!entry)return false;install(entry.before,'history-preview',entry.label);past.pop();future.push(entry);notify(current,'undo',entry.label);return true;},
    redo(){live();if(transaction)this.cancel();const entry=future.at(-1);if(!entry)return false;install(entry.after,'history-preview',entry.label);future.pop();past.push(entry);notify(current,'redo',entry.label);return true;},
    reset(candidate){live();const next=cloneConfiguration(candidate);prepare(next,current);const previous=current;current=freeze(next);revision++;transaction=null;past.length=future.length=0;notify(previous,'reset','Restore');},
    subscribe(fn){live();listeners.add(fn);return ()=>listeners.delete(fn);},
    subscribeEvents(fn){live();eventListeners.add(fn);return ()=>eventListeners.delete(fn);},
    dispose(){disposed=true;listeners.clear();eventListeners.clear();past.length=future.length=0;transaction=null;},
  };return api;
}
