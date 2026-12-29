import { useEffect, useRef, type ReactNode } from "react";
import { Renderer, Program, Mesh, Triangle } from "ogl";
const vertex = "attribute vec2 position;\nattribute vec2 uv;\nvarying vec2 vUv;\nvoid main(){vUv=uv;gl_Position=vec4(position,0.0,1.0);}";
const fragment = `
precision highp float;
uniform float uTime;
uniform vec3 uResolution;
uniform vec2 uMouse;
uniform float uDown;
uniform float uIntensity;
varying vec2 vUv;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.02+17.1;a*=.5;}return v;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void main(){
 vec2 aspect=vec2(uResolution.x/uResolution.y,1.);
 vec2 uv=(vUv-.5)*aspect;
 vec2 mouse=(uMouse-.5)*aspect;
 float t=uTime*.22;
 float pointer=length(mouse);
 float tilt=.16*sin(t*.65)+mouse.x*.34;
 vec2 p=uv*rot(tilt);
 p-=mouse*.055;
 float r=length(p),a=atan(p.y,p.x);
 float field=fbm(vec2(a*2.8,r*8.-t*1.4));
 float wobble=.014*sin(a*5.+t)+.012*(field-.5);
 float ringRadius=.265+wobble;
 float ringWidth=.052+.012*field;
 float ring=exp(-pow((r-ringRadius)/ringWidth,2.));
 float innerRing=exp(-pow((r-.205)/.018,2.));
 float outerRing=exp(-pow((r-.345)/.024,2.));
 float spiral=sin(a*42.+r*210.-t*8.+field*7.);
 float etched=pow(.5+.5*spiral,15.);
 float contour=pow(.5+.5*sin((fbm(p*31.+t*.22)-.5)*47.),12.);
 float hairline=pow(.5+.5*sin(a*145.+r*620.+field*11.),20.);
 float sphere=1.-smoothstep(.174,.192,r);
 float photonRim=exp(-pow((r-.188)/.009,2.));
 float lens=exp(-pow((r-.202)/.028,2.));
 float jetAxis=abs(p.x+.018*sin(t*1.2));
 float jetMask=exp(-jetAxis*24.)*exp(-max(abs(p.y)-.31,0.)*4.2)*smoothstep(.14,.22,abs(p.y));
 float jetCore=exp(-jetAxis*65.)*exp(-max(abs(p.y)-.24,0.)*5.5)*smoothstep(.14,.2,abs(p.y));
 float jetFlow=pow(.5+.5*sin(p.y*135.-t*9.+fbm(p*24.)*8.),13.)*jetMask;
 float streamA=exp(-pow((p.x-.035*sin(p.y*9.+t)-.02)/.006,2.))*jetMask;
 float streamB=exp(-pow((p.x+.045*sin(p.y*7.-t*.8)+.025)/.008,2.))*jetMask;
 float neb=fbm(p*7.+vec2(t*.3,-t*.2));
 float nebula=smoothstep(.58,.84,neb)*exp(-r*1.8);
 float flare=(.35+uDown*2.1)*exp(-pow((r-ringRadius)/.105,2.))*(.5+.5*sin(a*4.-t*9.));
 float stars=0.;
 vec2 cell=floor(vUv*vec2(190.,110.));float h=hash(cell);
 if(h>.993){vec2 q=fract(vUv*vec2(190.,110.))-.5;stars=exp(-dot(q,q)*1100.)*(.45+.55*sin(uTime*2.+h*40.));}
 vec3 silver=vec3(.68,.78,.86),ice=vec3(.83,.91,.98),crimson=vec3(.72,.12,.22),ember=vec3(.24,.035,.07);
 vec3 col=vec3(0.);
 col+=mix(ember,crimson,clamp(etched*.8+flare*.55,0.,1.))*ring*.9;
 col+=silver*(ring*(.2+.48*contour)+hairline*ring*.6+outerRing*.14);
 col+=ice*(innerRing*.5+photonRim*.95+jetCore*.6+jetFlow*.34);
 col+=crimson*(lens*.22+nebula*.2+flare*.28);
 col+=vec3(.92,.28,.34)*(streamA*.8+streamB*.65);
 col+=vec3(.52,.66,.8)*stars;
 col*=uIntensity;
 col=mix(col,vec3(.006,.009,.016),sphere);
 col+=vec3(.12,.025,.045)*lens*.18;
 col*=1.+uDown*.24;
 float alpha=clamp(ring*.9+innerRing*.35+outerRing*.25+photonRim*.8+jetMask*.56+nebula*.17+stars*.8+sphere*.98,0.,.99);
 alpha*=uIntensity;
 gl_FragColor=vec4(col,alpha);
}`;

type Props={className?:string;intensity?:number;interactive?:boolean;children?:ReactNode};
export default function EtchedAccretion({className="",intensity=1,interactive=false,children}:Props){
 const host=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=host.current;if(!el)return;
  let renderer:Renderer;
  try{renderer=new Renderer({alpha:true,antialias:true,premultipliedAlpha:false,dpr:Math.min(window.devicePixelRatio||1,1.7)});}catch(e){console.error("WebGL unavailable",e);return;}
  const gl=renderer.gl;gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
  const program=new Program(gl,{vertex,fragment,transparent:true,uniforms:{uTime:{value:0},uResolution:{value:new Float32Array([1,1,1])},uMouse:{value:new Float32Array([.5,.5])},uDown:{value:0},uIntensity:{value:intensity}}});
  const mesh=new Mesh(gl,{geometry:new Triangle(gl),program});let raf=0;
  const resize=()=>{const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);renderer.setSize(w,h);program.uniforms.uResolution.value=new Float32Array([gl.canvas.width,gl.canvas.height,gl.canvas.width/gl.canvas.height]);};
  const move=(e:PointerEvent)=>{const b=el.getBoundingClientRect();program.uniforms.uMouse.value[0]=(e.clientX-b.left)/b.width;program.uniforms.uMouse.value[1]=1-(e.clientY-b.top)/b.height;};
  const press=()=>{program.uniforms.uDown.value=1;};const release=()=>{program.uniforms.uDown.value=0;};
  const tick=(ms:number)=>{program.uniforms.uTime.value=ms*.001;renderer.render({scene:mesh});raf=requestAnimationFrame(tick);};
  el.appendChild(gl.canvas);resize();const observer=new ResizeObserver(resize);observer.observe(el);
  if(interactive){el.addEventListener("pointermove",move);el.addEventListener("pointerdown",press);window.addEventListener("pointerup",release);}
  raf=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(raf);observer.disconnect();if(interactive){el.removeEventListener("pointermove",move);el.removeEventListener("pointerdown",press);window.removeEventListener("pointerup",release);}if(gl.canvas.parentElement===el)el.removeChild(gl.canvas);gl.getExtension("WEBGL_lose_context")?.loseContext();};
 },[intensity,interactive]);
 return <div ref={host} className={"etched-accretion "+className}>{children}</div>;
}