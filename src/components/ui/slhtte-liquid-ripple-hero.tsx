"use client";

import { useEffect, useRef, useState } from "react";

type Ripple = { x: number; y: number; born: number; angle: number };

const photos = [
  "https://upload.wikimedia.org/wikipedia/commons/thumb/5/51/Warren_Buffett_KU_Visit.jpg/1280px-Warren_Buffett_KU_Visit.jpg",
  "https://upload.wikimedia.org/wikipedia/commons/e/ed/Benjamin_Franklin.png",
  "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&fm=jpg&q=90&w=1600",
];

const FIELD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 q;
layout(location=1) in vec2 center;
layout(location=2) in float radius;
layout(location=3) in float strength;
layout(location=4) in float angle;
uniform vec2 resolution;
out vec2 local;
out float power;
out float phase;
void main(){
  local=q*1.15;
  vec2 p=center+local*radius;
  gl_Position=vec4(p.x/resolution.x*2.0-1.0,1.0-p.y/resolution.y*2.0,0.0,1.0);
  power=strength; phase=angle;
}`;

const FIELD_FS = `#version 300 es
precision highp float;
in vec2 local; in float power; in float phase;
out vec4 color;
void main(){
  float r=length(local);
  float a=atan(local.y,local.x)+phase;
  float warped=r*(1.0+0.07*sin(3.0*a)+0.05*sin(5.0*a+1.7));
  float fall=1.0-smoothstep(0.5,1.0,warped);
  float core=mix(0.45,1.0,smoothstep(0.0,0.55,warped));
  color=vec4(fall*core*power,0.0,0.0,1.0);
}`;

const SCENE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 p;
out vec2 uv;
void main(){ gl_Position=vec4(p,0.0,1.0); uv=p*0.5+0.5; }`;

const SCENE_FS = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D field;
uniform sampler2D image0;
uniform sampler2D image1;
uniform sampler2D image2;
uniform vec4 rect0; uniform vec4 rect1; uniform vec4 rect2;
uniform vec2 resolution;
uniform vec3 imageAspect;
out vec4 color;
float inside(vec2 p,vec4 r){
  vec2 aa=max(fwidth(p),vec2(1.0));
  return smoothstep(r.x-aa.x,r.x+aa.x,p.x)* (1.0-smoothstep(r.x+r.z-aa.x,r.x+r.z+aa.x,p.x))*
         smoothstep(r.y-aa.y,r.y+aa.y,p.y)* (1.0-smoothstep(r.y+r.w-aa.y,r.y+r.w+aa.y,p.y));
}
vec3 photo(sampler2D tex,vec4 r,vec2 p,float sourceAspect){
  vec2 q=clamp((p-r.xy)/r.zw,0.0,1.0);
  float boxAspect=r.z/r.w;
  if(sourceAspect>boxAspect) q.x=(q.x-0.5)*(boxAspect/sourceAspect)+0.5;
  else q.y=(q.y-0.5)*(sourceAspect/boxAspect)+0.5;
  vec3 rgb=texture(tex,q).rgb;
  float luminance=dot(rgb,vec3(0.2126,0.7152,0.0722));
  return vec3(luminance);
}
void main(){
  vec2 screen=vec2(uv.x*resolution.x,(1.0-uv.y)*resolution.y);
  float f=texture(field,uv).r;
  float a=6.2831853*f;
  vec2 p=screen+vec2(sin(a),cos(a))*f*150.0;
  float a0=inside(p,rect0),a1=inside(p,rect1),a2=inside(p,rect2);
  vec3 c=vec3(0.885,0.895,0.905);
  c=mix(c,photo(image0,rect0,p,imageAspect.x),a0);
  c=mix(c,photo(image1,rect1,p,imageAspect.y),a1);
  c=mix(c,photo(image2,rect2,p,imageAspect.z),a2);
  color=vec4(c,1.0);
}`;

function shader(gl: WebGL2RenderingContext, type: number, source: string) {
  const s=gl.createShader(type); if(!s) return null;
  gl.shaderSource(s,source); gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){ console.error(gl.getShaderInfoLog(s)); gl.deleteShader(s); return null; }
  return s;
}
function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const v=shader(gl,gl.VERTEX_SHADER,vs), f=shader(gl,gl.FRAGMENT_SHADER,fs);
  if(!v||!f) return null;
  const p=gl.createProgram(); if(!p) return null;
  gl.attachShader(p,v); gl.attachShader(p,f); gl.linkProgram(p);
  gl.deleteShader(v); gl.deleteShader(f);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){ console.error(gl.getProgramInfoLog(p)); gl.deleteProgram(p); return null; }
  return p;
}

export default function SlhtteLiquidRippleHero({ onEnter }: { onEnter: () => void }) {
  const root=useRef<HTMLElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const imageRefs=[useRef<HTMLImageElement>(null),useRef<HTMLImageElement>(null),useRef<HTMLImageElement>(null)];
  const [exiting,setExiting]=useState(false);
  const exitTimer=useRef<number|null>(null);
  const enterOnce=useRef(false);
  const handleEnter=()=>{
    if(enterOnce.current)return;
    enterOnce.current=true;
    setExiting(true);
    exitTimer.current=window.setTimeout(onEnter,720);
  };

  useEffect(()=>{
    const el=root.current, cv=canvas.current;
    const imgs=imageRefs.map(r=>r.current);
    if(!el||!cv||imgs.some(x=>!x)) return;
    const images=imgs as HTMLImageElement[];
    const gl=cv.getContext("webgl2",{alpha:false,antialias:false,premultipliedAlpha:false});
    if(!gl) return;
    let disposed=false, raf=0, sweepStart=0, sweep=false, lastDrop=0, ready=false;
    let width=1,height=1,dpr=1,fieldW=1,fieldH=1;
    const ripples:Ripple[]=[];
    const MAX=160, life=2.6;
    let angle=0;
    const quad=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]);
    const fieldProgram=program(gl,FIELD_VS,FIELD_FS), sceneProgram=program(gl,SCENE_VS,SCENE_FS);
    if(!fieldProgram||!sceneProgram) return;
    const fieldVao=gl.createVertexArray(), sceneVao=gl.createVertexArray();
    const quadBuffer=gl.createBuffer(), instances=gl.createBuffer();
    gl.bindVertexArray(fieldVao);
    gl.bindBuffer(gl.ARRAY_BUFFER,quadBuffer); gl.bufferData(gl.ARRAY_BUFFER,quad,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,instances); gl.bufferData(gl.ARRAY_BUFFER,MAX*5*4,gl.DYNAMIC_DRAW);
    for(let i=1;i<=4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===1?2:1,gl.FLOAT,false,20,i===1?0:i*4);gl.vertexAttribDivisor(i,1);}
    gl.bindVertexArray(sceneVao); gl.bindBuffer(gl.ARRAY_BUFFER,quadBuffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0); gl.bindVertexArray(null);

    const fieldTex=gl.createTexture(), fbo=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,fieldTex); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,fieldTex,0);
    const textures=images.map(()=>{const t=gl!.createTexture();gl!.bindTexture(gl!.TEXTURE_2D,t);gl!.texImage2D(gl!.TEXTURE_2D,0,gl!.RGBA,1,1,0,gl!.RGBA,gl!.UNSIGNED_BYTE,new Uint8Array([12,14,18,255]));gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_MIN_FILTER,gl!.LINEAR_MIPMAP_LINEAR);gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_MAG_FILTER,gl!.LINEAR);gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_WRAP_S,gl!.CLAMP_TO_EDGE);gl!.texParameteri(gl!.TEXTURE_2D,gl!.TEXTURE_WRAP_T,gl!.CLAMP_TO_EDGE);return t;});
    const uniform=(p:WebGLProgram,n:string)=>gl!.getUniformLocation(p,n);
    const fu=uniform(fieldProgram,"resolution");
    const su={resolution:uniform(sceneProgram,"resolution"),field:uniform(sceneProgram,"field"),images:[0,1,2].map(i=>uniform(sceneProgram,"image"+i)),rects:[0,1,2].map(i=>uniform(sceneProgram,"rect"+i)),imageAspect:uniform(sceneProgram,"imageAspect")};
    const instanceData=new Float32Array(MAX*5);
    const resize=()=>{
      const r=el.getBoundingClientRect(); width=Math.max(1,r.width);height=Math.max(1,r.height);dpr=Math.min(devicePixelRatio||1,1.75);
      cv.width=Math.round(width*dpr);cv.height=Math.round(height*dpr);gl!.viewport(0,0,cv.width,cv.height);
      fieldW=Math.max(1,Math.round(width*.5));fieldH=Math.max(1,Math.round(height*.5));
      gl!.bindTexture(gl!.TEXTURE_2D,fieldTex);gl!.texImage2D(gl!.TEXTURE_2D,0,gl!.RGBA8,fieldW,fieldH,0,gl!.RGBA,gl!.UNSIGNED_BYTE,null);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER,fbo);gl!.framebufferTexture2D(gl!.FRAMEBUFFER,gl!.COLOR_ATTACHMENT0,gl!.TEXTURE_2D,fieldTex,0);gl!.bindFramebuffer(gl!.FRAMEBUFFER,null);
    };
    const add=(x:number,y:number,now:number)=>{if(ripples.length>=MAX)ripples.shift();ripples.push({x,y,born:now,angle});angle+=2.4;};
    const pointer=(e:PointerEvent)=>{if(e.pointerType==="touch"||!ready)return;const r=el.getBoundingClientRect();const now=performance.now();if(now-lastDrop<24)return;lastDrop=now;add(e.clientX-r.left,e.clientY-r.top,now);wake();};
    const touch=(e:TouchEvent)=>{if(!ready)return;const r=el.getBoundingClientRect(),now=performance.now();for(const t of Array.from(e.changedTouches)){if(now-lastDrop<24)continue;lastDrop=now;add(t.clientX-r.left,t.clientY-r.top,now);}wake();};
    const onContextLost=(e:Event)=>{e.preventDefault();cancelAnimationFrame(raf);};
    const draw=(now:number)=>{
      raf=0;
      if(disposed||!ready)return;
      if(sweep){const p=Math.min(1,(now-sweepStart)/1300);if(now-lastDrop>15){add(width*(.12+p*.76),height*(.5+Math.sin(p*Math.PI*2)*.12),now);lastDrop=now;}if(p>=1)sweep=false;}
      let count=0;
      for(let i=ripples.length-1;i>=0;i--){const rp=ripples[i],t=(now-rp.born)/1000;if(t>=life){ripples.splice(i,1);continue;}const fade=t>2?1-Math.pow((t-2)/.6,2):1;const b=count*5;instanceData[b]=rp.x;instanceData[b+1]=rp.y;instanceData[b+2]=(600-410*Math.exp(-t/.9))*.5;instanceData[b+3]=.5*Math.exp(-t/.33)*Math.max(0,fade);instanceData[b+4]=rp.angle+.5*t;count++;}
      gl!.bindFramebuffer(gl!.FRAMEBUFFER,fbo);gl!.viewport(0,0,fieldW,fieldH);gl!.clearColor(0,0,0,0);gl!.clear(gl!.COLOR_BUFFER_BIT);
      if(count){gl!.enable(gl!.BLEND);gl!.blendFunc(gl!.ONE,gl!.ONE);gl!.useProgram(fieldProgram);gl!.uniform2f(fu,width,height);gl!.bindVertexArray(fieldVao);gl!.bindBuffer(gl!.ARRAY_BUFFER,instances);gl!.bufferSubData(gl!.ARRAY_BUFFER,0,instanceData.subarray(0,count*5));gl!.drawArraysInstanced(gl!.TRIANGLES,0,6,count);gl!.disable(gl!.BLEND);}
      gl!.bindFramebuffer(gl!.FRAMEBUFFER,null);gl!.viewport(0,0,cv.width,cv.height);gl!.useProgram(sceneProgram);gl!.uniform2f(su.resolution,width,height);gl!.uniform3f(su.imageAspect,...images.map(img=>img.naturalWidth/Math.max(1,img.naturalHeight)) as [number,number,number]);
      gl!.activeTexture(gl!.TEXTURE0);gl!.bindTexture(gl!.TEXTURE_2D,fieldTex);gl!.uniform1i(su.field,0);
      textures.forEach((t,i)=>{gl!.activeTexture(gl!.TEXTURE1+i);gl!.bindTexture(gl!.TEXTURE_2D,t);gl!.uniform1i(su.images[i],i+1);const r=images[i].getBoundingClientRect(),hr=el.getBoundingClientRect();gl!.uniform4f(su.rects[i],r.left-hr.left,r.top-hr.top,r.width,r.height);});
      gl!.bindVertexArray(sceneVao);gl!.drawArrays(gl!.TRIANGLES,0,6);gl!.bindVertexArray(null);
      if(ripples.length||sweep)raf=requestAnimationFrame(draw);
    };
    const schedule=()=>{if(!raf)raf=requestAnimationFrame(draw);};
    const wake=()=>schedule();
    const enterSweep=()=>{sweep=true;sweepStart=performance.now();schedule();};
    const observer=new ResizeObserver(()=>{resize();schedule();});observer.observe(el);
    window.addEventListener("pointermove",pointer);window.addEventListener("touchstart",touch,{passive:true});window.addEventListener("touchmove",touch,{passive:true});cv.addEventListener("webglcontextlost",onContextLost);
    resize();
    const motion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    Promise.all(images.map(async(img,i)=>{
      try{await img.decode();}catch{}
      if(disposed||!img.naturalWidth)return;
      gl!.bindTexture(gl!.TEXTURE_2D,textures[i]);
      gl!.pixelStorei(gl!.UNPACK_FLIP_Y_WEBGL,0);
      gl!.texImage2D(gl!.TEXTURE_2D,0,gl!.RGBA,gl!.RGBA,gl!.UNSIGNED_BYTE,img);
      gl!.generateMipmap(gl!.TEXTURE_2D);
    })).then(()=>{
      if(disposed)return;
      ready=true;
      el.classList.add("slhtte-ready");
      if(!motion)enterSweep();
      else schedule();
    });
    return ()=>{disposed=true;if(exitTimer.current!==null)window.clearTimeout(exitTimer.current);cancelAnimationFrame(raf);observer.disconnect();window.removeEventListener("pointermove",pointer);window.removeEventListener("touchstart",touch);window.removeEventListener("touchmove",touch);cv.removeEventListener("webglcontextlost",onContextLost);textures.forEach(t=>t&&gl!.deleteTexture(t));gl!.deleteTexture(fieldTex);gl!.deleteFramebuffer(fbo);gl!.deleteBuffer(quadBuffer);gl!.deleteBuffer(instances);gl!.deleteVertexArray(fieldVao);gl!.deleteVertexArray(sceneVao);gl!.deleteProgram(fieldProgram);gl!.deleteProgram(sceneProgram);};
  },[]);

  return <main ref={root} className={"slhtte-hero"+(exiting?" slhtte-exiting":"")} aria-label="BTrade introduction">
    <div className="slhtte-photos">
      {photos.map((src,i)=><img key={src} ref={imageRefs[i]} className={`slhtte-photo slhtte-photo-${i}`} src={src} alt={["Warren Buffett portrait","Benjamin Franklin portrait","Stock market chart"][i]} crossOrigin="anonymous" decoding="async" loading="eager" />)}
    </div>
    <canvas ref={canvas} className="slhtte-canvas" aria-hidden="true"/>
    <svg className="slhtte-guides" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true"><circle cx="720" cy="450" r="507"/><circle cx="720" cy="450" r="680"/><path d="M720 -200V1100M-100 450H1540M0 0L1440 900M1440 0L0 900"/></svg>
    <div className="slhtte-wordmark" aria-label="BTRADE"><span>B</span><i>T</i><span>R</span><i>A</i><span>D</span><i>E</i></div>
    <p className="slhtte-quote">CLARITY BEGINS WHERE UNCERTAINTY ENDS.</p>
    <button className="slhtte-enter" onClick={handleEnter} disabled={exiting}>ENTER WORKSPACE <span>↗</span></button>
  </main>;
}
