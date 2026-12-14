import {mountSculpture} from './player.js';
import {cloneConfiguration} from '../configuration/schema.js';
/** Register once; each element exclusively owns its canvas, events and resources. */
export function defineSculptureElement(name='ribbon-sculpture'){
 if(customElements.get(name))return customElements.get(name);
 class SculptureElement extends HTMLElement{
  static observedAttributes=['interactive','automatic'];
  constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<style>:host{display:block;position:relative;min-height:200px}canvas{display:block;width:100%;height:100%;position:absolute;inset:0}p{position:absolute;top:0;left:0;margin:0}</style><canvas></canvas><p role="status"></p>';}
  set configuration(value){const next=cloneConfiguration(value);if(this.player)this.player.update(next);this._configuration=next;if(this.isConnected&&!this.player)this.connectedCallback();}
  get configuration(){return this._configuration?cloneConfiguration(this._configuration):null;}
  play(){this.player?.play();}
  pause(){this.player?.pause();}
  restart(){this.player?.restart();}
  seek(time){this.player?.seek(time);}
  connectedCallback(){if(this.player||!this._configuration)return;const status=this.shadowRoot.querySelector('p');try{this.player=mountSculpture(this.shadowRoot.querySelector('canvas'),this._configuration,{interactive:this.getAttribute('interactive')!=='false',automatic:this.getAttribute('automatic')!=='false',onError:e=>{status.textContent=e.message;}});status.textContent='';}catch(error){status.textContent='Sculpture unavailable: '+error.message;}}
  disconnectedCallback(){this.player?.dispose();this.player=null;this.shadowRoot.querySelector('canvas').replaceWith(this.ownerDocument.createElement('canvas'));}
  attributeChangedCallback(){if(this.player){this.disconnectedCallback();this.connectedCallback();}}
 }
 customElements.define(name,SculptureElement);return SculptureElement;
}
