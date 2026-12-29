import { useEffect, useRef, type ReactNode } from "react";
import { Renderer, Program, Mesh, Triangle } from "ogl";

const vertex = `attribute vec2 position;
attribute vec2 uv;
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position,0.0,1.0);}`;

const fragment = `
precision highp float;
uniform float uTime;
uniform vec3 uResolution;
uniform vec2 uMouse;
uniform float uDown;
uniform float uIntensity;
varying vec2 vUv;

float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}
float fbm(vec2 p){
 float v=0.,a=.5;
 for(int i=0;i<6;i++){v+=a*noise(p);p=p*2.03+vec2(13.1,7.7);a*=.5;}
 return v;
}
mat2 rotate2d(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}

void main(){
 vec2 uv=(vUv-.5)*vec2(uResolution.x/uResolution.y,1.);
 vec2 mouse=(uMouse-.5)*vec2(uResolution.x/uResolution.y,1.);
 float t=uTime;
 float pointer=clamp(length(mouse),0.,.8);
 float tilt=-.12+mouse.x*.18+.035*sin(t*.22);
 vec2 p=rotate2d(tilt)*(uv-mouse*.035);
 // A wide, tilted accretion plane seen in perspective.
 vec2 disk=vec2(p.x,p.y*2.22);
 float r=length(disk);
 float a=atan(disk.y,disk.x);
 float turbulence=fbm(vec2(a*2.5,r*7.5-t*.24));
 float inner=.105+.008*sin(a*5.+t*.8);
 float outer=.455+.025*(turbulence-.5);
 float discMask=smoothstep(inner-.035,inner+.035,r)*(1.-smoothstep(outer-.025,outer+.035,r));
 float radialGlow=exp(-pow((r-.19)/.13,2.));
 float innerGlow=exp(-pow((r-.115)/.025,2.));
 float outerRim=exp(-pow((r-.445)/.018,2.));
 float spiralA=sin(a*38.+r*170.-t*1.7+turbulence*8.);
 float spiralB=sin(a*83.-r*290.+t*1.15);
 float etched=pow(.5+.5*spiralA,11.);
 float fineEtch=pow(.5+.5*spiralB,17.);
 float streak=pow(.5+.5*sin(r*430.-a*13.+t*2.8),24.);
 float bands=pow(.5+.5*sin((fbm(disk*26.+t*.035)-.5)*48.),12.);
 float grain=noise(vUv*vec2(950.,540.)+t*.2);

 // Black-hole sphere and its bright gravitational photon rim.
 float sphereR=length(p-vec2(0.,.002));
 float sphere=1.0-smoothstep(.078,.083,sphereR);
 float photon=exp(-pow((sphereR-.086)/.008,2.));
 float lens=exp(-pow((sphereR-.105)/.025,2.));
 float corona=exp(-pow((sphereR-.125)/.045,2.));

 // Vertical polar jets, with a bright central spine and turbulent filaments.
 float jetX=abs(p.x+.006*sin(p.y*8.+t*.7));
 float jetEnvelope=exp(-jetX*18.)*exp(-max(abs(p.y)-.09,0.)*3.3)*smoothstep(.075,.13,abs(p.y));
 float jetCore=exp(-jetX*58.)*exp(-max(abs(p.y)-.09,0.)*4.)*smoothstep(.08,.12,abs(p.y));
 float jetPulse=.35+.65*pow(.5+.5*sin(p.y*68.-t*3.2+fbm(p*19.)*5.),5.);
 float jetStrands=pow(.5+.5*sin(p.y*145.-t*4.8+fbm(p*32.)*8.),13.)*jetEnvelope;
 float beam=exp(-pow(p.x/.012,2.))*exp(-max(abs(p.y)-.1,0.)*7.)*smoothstep(.085,.14,abs(p.y));

 // Etched contour nebula surrounding the disc.
 float n1=fbm(p*5.4+vec2(t*.025,-t*.018));
 float n2=fbm(p*13.0-vec2(t*.018,t*.012));
 float contour=pow(.5+.5*sin((n1-.5)*43.+n2*5.),13.);
 float nebula=smoothstep(.47,.78,n1)*exp(-abs(p.y)*1.5);
 float filaments=pow(.5+.5*sin((n2-.5)*65.),16.)*smoothstep(.38,.68,n1);

 // Pointer movement bends the field; holding feeds the disc with a flare.
 float flare=(.25+uDown*2.4)*exp(-pow((r-.27)/.17,2.))*(.5+.5*sin(a*5.-t*2.));
 float stars=0.;
 vec2 cell=floor(vUv*vec2(180.,105.));float h=hash(cell);
 if(h>.994){vec2 q=fract(vUv*vec2(180.,105.))-.5;stars=exp(-dot(q,q)*1250.)*(.45+.55*sin(t*2.+h*40.));}

 vec3 black=vec3(.002,.003,.006);
 vec3 crimson=vec3(.42,.018,.055);
 vec3 redHot=vec3(.83,.075,.12);
 vec3 silver=vec3(.53,.61,.69);
 vec3 white=vec3(.91,.94,.98);
 vec3 col=black;
 col+=crimson*(discMask*(.22+.34*etched)+radialGlow*.42);
 col+=redHot*(discMask*(fineEtch*.45+streak*.24)+outerRim*.22+flare*.28);
 col+=silver*(discMask*(bands*.48+etched*.24+fineEtch*.16)+radialGlow*.2);
 col+=white*(innerGlow*.72+photon*1.25+jetCore*.8+beam*.24);
 col+=vec3(.68,.73,.8)*(corona*.38+jetStrands*.42+filaments*nebula*.12);
 col+=vec3(.22,.025,.055)*(nebula*.42+contour*nebula*.13);
 col+=white*stars;
 col+=vec3(.8,.22,.28)*flare*.18;
 col*=uIntensity;
 col=mix(col,black,sphere);
 col+=white*photon*.22;
 col+=vec3(.025,.008,.014)*grain*.22;
 float alpha=clamp(discMask*.96+photon*.95+corona*.3+jetEnvelope*.7+nebula*.34+stars*.9+sphere*.98,0.,1.);
 gl_FragColor=vec4(col,alpha);
}`;

type Props={className?:string;intensity?:number;interactive?:boolean;children?:ReactNode};

export default function EtchedAccretion({className="",intensity=1,interactive=false,children}:Props){
 const host=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=host.current;if(!el)return;
  let renderer:Renderer;
  try{renderer=new Renderer({alpha:true,antialias:true,premultipliedAlpha:false,dpr:Math.min(window.devicePixelRatio||1,1.7)});}
  catch(e){console.error("WebGL unavailable",e);return;}
  const gl=renderer.gl;
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
  const program=new Program(gl,{vertex,fragment,transparent:true,uniforms:{
   uTime:{value:0},uResolution:{value:new Float32Array([1,1,1])},
   uMouse:{value:new Float32Array([.5,.5])},uDown:{value:0},uIntensity:{value:intensity}
  }});
  const mesh=new Mesh(gl,{geometry:new Triangle(gl),program});let raf=0;
  const resize=()=>{
   const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);
   renderer.setSize(w,h);
   program.uniforms.uResolution.value=new Float32Array([gl.canvas.width,gl.canvas.height,gl.canvas.width/gl.canvas.height]);
  };
  const move=(e:PointerEvent)=>{
   const b=el.getBoundingClientRect();
   program.uniforms.uMouse.value[0]=(e.clientX-b.left)/b.width;
   program.uniforms.uMouse.value[1]=1-(e.clientY-b.top)/b.height;
  };
  const press=()=>{program.uniforms.uDown.value=1;};
  const release=()=>{program.uniforms.uDown.value=0;};
  const tick=(ms:number)=>{program.uniforms.uTime.value=ms*.001;renderer.render({scene:mesh});raf=requestAnimationFrame(tick);};
  el.appendChild(gl.canvas);resize();
  const observer=new ResizeObserver(resize);observer.observe(el);
  if(interactive){el.addEventListener("pointermove",move);el.addEventListener("pointerdown",press);window.addEventListener("pointerup",release);}
  raf=requestAnimationFrame(tick);
  return()=>{
   cancelAnimationFrame(raf);observer.disconnect();
   if(interactive){el.removeEventListener("pointermove",move);el.removeEventListener("pointerdown",press);window.removeEventListener("pointerup",release);}
   if(gl.canvas.parentElement===el)el.removeChild(gl.canvas);
   gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
 },[intensity,interactive]);
 return <div ref={host} className={"etched-accretion "+className}>{children}</div>;
}