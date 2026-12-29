import { useEffect, useRef } from "react";
import { Renderer, Program, Mesh, Color, Triangle } from "ogl";

const vertex = `
attribute vec2 uv;
attribute vec2 position;
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position,0.0,1.0);}
`;

const fragment = `
precision highp float;
uniform float uTime;
uniform vec3 uResolution;
uniform vec2 uFocal;
uniform float uDensity;
uniform float uHueShift;
uniform float uSpeed;
uniform vec2 uMouse;
uniform float uGlowIntensity;
uniform float uSaturation;
uniform float uPulseIntensity;
uniform float uEnergyFlow;
uniform float uBrightness;
varying vec2 vUv;
#define NUM_LAYERS 3.0
float Hash21(vec2 p){p=fract(p*vec2(234.67,891.23));p+=dot(p,p+56.78);return fract(p.x*p.y);}
vec3 hsv2rgb(vec3 c){vec4 K=vec4(1.,2./3.,1./3.,3.);vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www);return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(Hash21(i),Hash21(i+vec2(1.,0.)),u.x),mix(Hash21(i+vec2(0.,1.)),Hash21(i+vec2(1.)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p*=2.;a*=.5;}return v;}
vec2 curl(vec2 p){float e=.01;return vec2(fbm(p-vec2(0.,e))-fbm(p+vec2(0.,e)),fbm(p+vec2(e,0.))-fbm(p-vec2(e,0.)))/(2.*e);}
float PlasmaNode(vec2 uv,vec2 offset,float seed,float time){vec2 n=offset+.3*sin(time*.5+seed*6.28)*vec2(cos(seed*12.34),sin(seed*23.45));float d=length(uv-n),pulse=sin(time*2.+seed*10.)*.5+.5;return (.02+.01*pulse)/(d+.01)*smoothstep(.8,0.,d);}
vec3 PlasmaWeb(vec2 uv){vec3 col=vec3(0.);float time=uTime*uSpeed;uv+=curl(uv*2.+time*.1)*uEnergyFlow*.1;vec2 gridSize=vec2(4.,3.)*uDensity,grid=uv*gridSize,gridId=floor(grid),gridUv=fract(grid)-.5;
for(int y=-1;y<=1;y++){for(int x=-1;x<=1;x++){vec2 off=vec2(float(x),float(y)),id=gridId+off;float seed=Hash21(id);vec2 no=(vec2(Hash21(id+1.),Hash21(id+2.))-.5)*.8;float node=PlasmaNode(gridUv,off+no,seed,time);float hue=fract(Hash21(id+3.)+uHueShift/360.+time*.05);col+=node*hsv2rgb(vec3(hue,uSaturation,uBrightness));}}
float sn=fbm(uv*8.+time*.2),streams=smoothstep(.3,.7,sn);streams*=smoothstep(0.,.1,sin(uv.x*15.+time))*.3;streams+=smoothstep(0.,.1,sin(uv.y*12.+time*1.2))*.3;col+=streams*hsv2rgb(vec3(fract(uHueShift/360.+.5+time*.03),uSaturation*.8,uBrightness*.6))*uGlowIntensity;
vec2 puv=uv*20.+time*vec2(.5,.3);float particles=0.;for(int i=0;i<3;i++){vec2 id=floor(puv+float(i)*123.45);float seed=Hash21(id);if(seed>.85){vec2 pp=fract(puv+float(i)*123.45)-.5;pp+=.3*sin(time+seed*20.)*vec2(cos(seed*15.),sin(seed*18.));float d=length(pp);particles+=(.005*uGlowIntensity)/(d+.001)*smoothstep(.3,0.,d);}}col+=particles*hsv2rgb(vec3(fract(uHueShift/360.+.8),uSaturation,uBrightness));return col;}
void main(){vec2 focal=uFocal*uResolution.xy,uv=(vUv*uResolution.xy-focal)/uResolution.y;vec2 mouse=(uMouse*uResolution.xy-focal)/uResolution.y;vec2 delta=mouse-uv;uv+=normalize(delta)*(1./(dot(delta,delta)+1.))*0.015;vec3 col=vec3(0.);for(float i=0.;i<1.;i+=1./NUM_LAYERS){float depth=i+.5,scale=mix(1.,2.,depth),fade=(1.-depth*depth)*.8;col+=PlasmaWeb(uv*scale+i*100.)*fade;}float pulse=sin(uTime*uSpeed*2.)*.5+.5;col*=1.+pulse*uPulseIntensity*.3;float alpha=min(smoothstep(0.,.5,length(col)),1.);gl_FragColor=vec4(col,alpha);}
`;

export default function PlasmaWeb(){
 const host=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=host.current;if(!el)return;
  const renderer=new Renderer({alpha:true,premultipliedAlpha:false});
  const gl=renderer.gl;gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
  const program=new Program(gl,{vertex,fragment,uniforms:{
   uTime:{value:0},uResolution:{value:new Color(gl.canvas.width,gl.canvas.height,1)},
   uFocal:{value:new Float32Array([.5,.5])},uDensity:{value:1.15},uHueShift:{value:190},
   uSpeed:{value:.72},uMouse:{value:new Float32Array([.5,.5])},uGlowIntensity:{value:1.05},
   uSaturation:{value:.78},uPulseIntensity:{value:.55},uEnergyFlow:{value:1.15},uBrightness:{value:.92}
  }});
  const mesh=new Mesh(gl,{geometry:new Triangle(gl),program});let raf=0;
  const resize=()=>{renderer.setSize(el.clientWidth,el.clientHeight);program.uniforms.uResolution.value=new Color(gl.canvas.width,gl.canvas.height,gl.canvas.width/gl.canvas.height);};
  const move=(e:MouseEvent)=>{const r=el.getBoundingClientRect();program.uniforms.uMouse.value[0]=(e.clientX-r.left)/r.width;program.uniforms.uMouse.value[1]=1-(e.clientY-r.top)/r.height;};
  const tick=(t:number)=>{program.uniforms.uTime.value=t*.001;renderer.render({scene:mesh});raf=requestAnimationFrame(tick);};
  el.appendChild(gl.canvas);resize();window.addEventListener("resize",resize);el.addEventListener("mousemove",move);raf=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(raf);window.removeEventListener("resize",resize);el.removeEventListener("mousemove",move);if(gl.canvas.parentElement===el)el.removeChild(gl.canvas);gl.getExtension("WEBGL_lose_context")?.loseContext();};
 },[]);
 return <div ref={host} className="plasma-web-background" aria-hidden="true"/>;
}
