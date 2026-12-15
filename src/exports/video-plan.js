import {sample,ROTATION} from '../animation/clip.js';

export const codecs={
 vp9:{label:'WebM · VP9',ext:'webm'},
 vp8:{label:'WebM · VP8',ext:'webm'},
 avc:{label:'MP4 · H.264',ext:'mp4'}
};
const MiB=1024**2;
export const maxVideoBytes=48*MiB;
export const maxQueue=3;

export function videoOptions(document,options){
 const a=document.animation,authored=a.tracks.length>0;
 const time=options.time??0,end=authored?(options.end??a.duration):undefined;
 const duration=options.duration??(authored?(end-time)/a.rate:10);
 const {width=1280,height=720,fps=30,codec='vp9',bitrate=6000000}=options;
 if(typeof codec!=='string'||!Object.hasOwn(codecs,codec))throw new Error('Choose WebM VP9, VP8 or MP4 H.264.');
 if(![24,30,60].includes(fps))throw new Error('Select 24, 30 or 60 fps.');
 if(![width,height].every(x=>Number.isInteger(x)&&x>=64&&x<=1920&&x%2===0)||width*height>1920*1080)
   throw new Error('Use even dimensions from 64 to 1920, up to 2,073,600 pixels.');
 if(!Number.isFinite(time)||time<0||time>3600||authored&&(!Number.isFinite(end)||end<=time||end>a.duration))
   throw new Error('Select an increasing range inside the clip.');
 if(!Number.isFinite(duration)||duration<1/fps||duration>60)throw new Error('Choose at least one frame and at most 60 seconds.');
 if(!Number.isInteger(bitrate)||bitrate<250000||bitrate>32000000)throw new Error('Use a bitrate from 250 to 32,000 kbps.');
 const frames=Math.round(duration*fps);
 if(frames>1800)throw new Error('Maximum 1,800 frames. Shorten the duration or lower the frame rate.');
 if(frames/fps*bitrate/8>maxVideoBytes*.85)throw new Error('Lower bitrate or duration to leave room in the 48 MiB video budget.');
 if(document.background.type==='transparent')throw new Error('Video requires an opaque background. Choose a solid, gradient or environment background first.');
 return {codec,width,height,time,end:authored?end:time+frames/fps,duration:frames/fps,frames,fps,bitrate};
}

// Sample the source interval [start,end) evenly, even when output length rounds to a frame.
export function videoFrameAt(o,index){
 if(!Number.isInteger(index)||index<0||index>=o.frames)throw new RangeError('Frame outside export range');
 const pts=i=>Math.round(i*1e6/o.fps);
 return {time:o.time+(o.end-o.time)*index/o.frames,timestamp:pts(index),duration:pts(index+1)-pts(index)};
}

export function videoEstimate(d,o,renderBytes){
 const matches=d.animation.tracks.length?d.animation.tracks.every(track=>{
   const a=sample(track,o.time),b=sample(track,o.end);
   return track.target===ROTATION?Math.abs(a.reduce((sum,x,i)=>sum+x*b[i],0))>1-1e-7:JSON.stringify(a)===JSON.stringify(b);
 }):false;
 const outputBytes=Math.ceil(o.duration*o.bitrate/8);
 // Frame surfaces, staging, mux buffer, hash/ZIP and preview copies. Driver allocations vary.
 const workingBytes=renderBytes+o.width*o.height*4*(maxQueue+3)+6*Math.min(maxVideoBytes,outputBytes*1.5)+32*MiB;
 return {outputBytes,workingBytes,matchingEndpoints:matches};
}

export function encoderConfig({codec,width,height,bitrate,fps}){
 const mb=Math.ceil(width/16)*Math.ceil(height/16);
 const level=mb<=3600&&mb*fps<=108000&&bitrate<=14000000?'1f':mb<=8192&&mb*fps<=245760&&bitrate<=20000000?'28':'2a';
 const config={codec:codec==='avc'?'avc1.4200'+level:codec==='vp9'?'vp09.00.41.08':'vp8',
  width,height,framerate:fps,bitrate,latencyMode:'quality'};
 if(codec==='avc')config.avc={format:'avc'};
 return config;
}

export async function supportsVideo(o,api=globalThis){
 if(!api.VideoFrame||!api.VideoEncoder?.isConfigSupported)return false;
 try{return (await api.VideoEncoder.isConfigSupported(encoderConfig(o))).supported===true;}
 catch{return false;}
}
