import { useEffect, useRef } from 'react';

export default function CosmicIntro({onEnter}:{onEnter:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const el=canvas.current;if(!el)return;const ctx=el.getContext('2d');if(!ctx)return;
  let raf=0,w=0,h=0,t=0;const points=Array.from({length:95},(_,i)=>({x:Math.random(),y:Math.random(),r:Math.random()*1.8+.35,s:Math.random()*.0007+.00015,p:Math.random()*6.28}));
  const resize=()=>{const d=Math.min(window.devicePixelRatio||1,2);w=el.clientWidth;h=el.clientHeight;el.width=w*d;el.height=h*d;ctx.setTransform(d,0,0,d,0,0)};
  const draw=()=>{t+=.008;ctx.clearRect(0,0,w,h);const g=ctx.createRadialGradient(w*.53,h*.48,5,w*.53,h*.48,Math.max(w,h)*.7);g.addColorStop(0,'rgba(21,88,105,.32)');g.addColorStop(.48,'rgba(20,42,65,.18)');g.addColorStop(1,'rgba(5,9,16,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
   points.forEach((p,i)=>{const x=(p.x*w+Math.sin(t+p.p)*22+w)%w,y=(p.y*h+Math.cos(t*.7+p.p)*18+h)%h;const pulse=.5+.5*Math.sin(t*2+p.p);ctx.beginPath();ctx.arc(x,y,p.r+pulse*.7,0,Math.PI*2);ctx.fillStyle='rgba(105,210,226,'+(.22+pulse*.55)+')';ctx.shadowBlur=14;ctx.shadowColor='rgba(71,190,221,.8)';ctx.fill();ctx.shadowBlur=0;
    for(let j=i+1;j<points.length;j++){const q=points[j],qx=q.x*w+Math.sin(t+q.p)*22,qy=q.y*h+Math.cos(t*.7+q.p)*18,dist=Math.hypot(x-qx,y-qy);if(dist<105){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(qx,qy);ctx.strokeStyle='rgba(82,175,200,'+((1-dist/105)*.13)+')';ctx.lineWidth=.65;ctx.stroke()}}
   });raf=requestAnimationFrame(draw)};
  resize();window.addEventListener('resize',resize);draw();return()=>{cancelAnimationFrame(raf);window.removeEventListener('resize',resize)};
 },[]);
 return <div className="cosmic-intro"><canvas ref={canvas}/><div className="cosmic-vignette"/><div className="cosmic-content"><div className="cosmic-orbit"><span>B</span></div><div className="cosmic-kicker">MARKET INTELLIGENCE WORKSPACE</div><h1>BTRADE<span>.</span></h1><p>Clarity in every decision.</p><button onClick={onEnter}>ENTER WORKSPACE <span>↗</span></button><small>PERSONAL TRADING TERMINAL · 2026</small></div></div>
}