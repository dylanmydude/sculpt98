import {Euler,Quaternion,Vector3} from 'three';

const X=new Vector3(1,0,0),Y=new Vector3(0,1,0);

// Manual orientation is independent of scroll progress. During a drag, progress
// is consumed but contributes no rotation; release never replays that movement.
export class RibbonRotation {
  constructor(pose){
    this.current=new Quaternion();this.target=new Quaternion();this.manual=new Quaternion();
    this.dragTarget=new Quaternion();this.scratch=new Quaternion();this.tilt=new Quaternion();
    this.scrollAngle=0;this.progress=0;this.dragging=false;this.reset(pose);
  }
  reset(pose){
    this.manual.setFromEuler(new Euler(...pose));this.current.copy(this.manual);this.target.copy(this.manual);
    this.scrollAngle=0;this.dragging=false;
  }
  scroll(progress,speed,enabled){
    if(enabled&&!this.dragging)this.scrollAngle+=(progress-this.progress)*1.5*speed;
    this.progress=progress;
  }
  start(){this.dragging=true;this.dragTarget.copy(this.current);this.target.copy(this.current);}
  drag(dx,dy){
    if(!this.dragging)return;
    this.scratch.setFromAxisAngle(Y,dx*.006);this.dragTarget.premultiply(this.scratch);
    this.scratch.setFromAxisAngle(X,dy*.006);this.dragTarget.premultiply(this.scratch).normalize();
  }
  end(){
    if(!this.dragging)return;
    this.manual.copy(this.dragTarget).premultiply(this.scratch.setFromAxisAngle(Y,-this.scrollAngle));
    this.dragging=false;
  }
  freeze(){
    this.dragging=false;this.manual.copy(this.current);this.target.copy(this.current);this.scrollAngle=0;
  }
  step(dt,{motion=true,turntable=false,speed=.6,pointerX=0,pointerY=0}={}){
    if(this.dragging)this.target.copy(this.dragTarget);
    else {
      if(motion&&turntable)this.scrollAngle+=dt*.22*speed;
      this.target.copy(this.manual).premultiply(this.scratch.setFromAxisAngle(Y,this.scrollAngle));
      if(motion){this.tilt.setFromEuler(new Euler(pointerY*.08,pointerX*.1,pointerX*.025));this.target.premultiply(this.tilt);}
    }
    if(motion)this.current.slerp(this.target,1-Math.exp(-dt*(this.dragging?18:8)));
    else this.current.copy(this.target); // Direct manual manipulation, no inertia.
    return (motion&&turntable&&speed>0&&!this.dragging)||this.current.angleTo(this.target)>.0002;
  }
}
