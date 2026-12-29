import { useEffect, useRef } from 'react';

type Point = { x: number; y: number; age: number; strength: number };

export default function CosmicIntro({ onEnter }: { onEnter: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const enterRef = useRef(onEnter);
  useEffect(() => { enterRef.current = onEnter; }, [onEnter]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let width = 0, height = 0, dpr = 1, raf = 0;
    let pointer = { x: -1000, y: -1000, active: false };
    let lastPointer = { x: -1000, y: -1000 };
    let time = 0;
    const points: Point[] = [];
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth; height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const addPoint = (x:number,y:number,strength=1) => {
      points.push({x,y,age:0,strength});
      if(points.length>36) points.shift();
    };
    const onMove = (e:PointerEvent) => {
      pointer={x:e.clientX,y:e.clientY,active:true};
      const dist=Math.hypot(pointer.x-lastPointer.x,pointer.y-lastPointer.y);
      if(dist>10){addPoint(pointer.x,pointer.y,Math.min(1.5,dist/80));lastPointer={...pointer};}
    };
    const onLeave = () => { pointer.active=false; };
    const onDown = (e:PointerEvent) => addPoint(e.clientX,e.clientY,1.8);
    resize();
    window.addEventListener('resize',resize);
    window.addEventListener('pointermove',onMove);
    window.addEventListener('pointerdown',onDown);
    window.addEventListener('pointerleave',onLeave);

    const draw = () => {
      time += reduced ? 0.002 : 0.008;
      ctx.clearRect(0,0,width,height);
      const cx=width*.5, cy=height*.47;
      const min=Math.min(width,height);
      const radius=Math.min(min*.205,190);
      const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,radius*2.5);
      glow.addColorStop(0,'rgba(103,174,190,.13)');
      glow.addColorStop(.42,'rgba(61,107,137,.075)');
      glow.addColorStop(1,'rgba(4,9,18,0)');
      ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);

      // Fine orbital paths
      ctx.save();ctx.translate(cx,cy);ctx.rotate(-.22+Math.sin(time*.22)*.035);
      for(let i=0;i<4;i++){
        ctx.beginPath();ctx.ellipse(0,0,radius*(1.34+i*.24),radius*(.39+i*.055),0,0,Math.PI*2);
        ctx.strokeStyle=`rgba(157,207,219,${.12-i*.022})`;ctx.lineWidth=i===0?1:.65;ctx.stroke();
      }
      ctx.restore();

      // Central glass-like energy sphere
      const orb=ctx.createRadialGradient(cx-radius*.32,cy-radius*.4,radius*.03,cx,cy,radius);
      orb.addColorStop(0,'rgba(226,244,246,.96)');
      orb.addColorStop(.12,'rgba(135,190,203,.88)');
      orb.addColorStop(.38,'rgba(48,102,132,.86)');
      orb.addColorStop(.72,'rgba(17,39,62,.96)');
      orb.addColorStop(1,'rgba(4,11,22,1)');
      ctx.save();
      ctx.shadowColor='rgba(103,190,214,.42)';ctx.shadowBlur=42;
      ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.fillStyle=orb;ctx.fill();
      ctx.shadowBlur=0;
      ctx.save();ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.clip();
      const sheen=ctx.createLinearGradient(cx-radius,cy-radius,cx+radius,cy+radius);
      sheen.addColorStop(0,'rgba(255,255,255,.25)');sheen.addColorStop(.28,'rgba(142,211,222,.08)');sheen.addColorStop(.7,'rgba(0,0,0,.18)');sheen.addColorStop(1,'rgba(2,7,16,.7)');
      ctx.fillStyle=sheen;ctx.fillRect(cx-radius,cy-radius,radius*2,radius*2);
      for(let i=0;i<9;i++){
        const a=time*(.12+i*.012)+i*2.1;
        const rr=radius*(.25+(i%4)*.17);
        ctx.beginPath();ctx.ellipse(cx+Math.cos(a)*rr*.28,cy+Math.sin(a)*rr*.2,rr*.8,rr*.12,a*.4,0,Math.PI*2);
        ctx.strokeStyle=`rgba(182,231,239,${.12+(i%3)*.035})`;ctx.lineWidth=.8;ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();ctx.arc(cx,cy,radius+1,0,Math.PI*2);ctx.strokeStyle='rgba(190,233,240,.48)';ctx.lineWidth=1;ctx.stroke();
      ctx.restore();

      // Light filaments orbiting and responding to the pointer
      for(let j=0;j<7;j++){
        const phase=time*(.22+j*.018)+j*1.7;
        const start=phase;
        ctx.beginPath();
        for(let k=0;k<=100;k++){
          const t=k/100;
          const a=start+t*(1.6+Math.sin(time*.3+j)*.22);
          const rr=radius*(1.08+t*(.65+j*.045));
          const x=cx+Math.cos(a)*rr;
          const y=cy+Math.sin(a)*rr*.48+Math.sin(a*2+time+j)*radius*.055;
          if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        }
        ctx.strokeStyle=`rgba(111,205,220,${.13+(j%3)*.055})`;ctx.lineWidth=j===1?1.5:.7;ctx.shadowColor='#75d7e5';ctx.shadowBlur=9;ctx.stroke();ctx.shadowBlur=0;
      }

      // Cursor ripples
      for(let i=points.length-1;i>=0;i--){
        const p=points[i];p.age+=.016;
        const life=p.age/1.25;
        if(life>=1){points.splice(i,1);continue;}
        const r=12+p.age*125;
        ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);
        ctx.strokeStyle=`rgba(157,222,231,${(1-life)*.34*p.strength})`;ctx.lineWidth=1;ctx.stroke();
        ctx.beginPath();ctx.arc(p.x,p.y,r*.72,0,Math.PI*2);
        ctx.strokeStyle=`rgba(104,177,200,${(1-life)*.14*p.strength})`;ctx.lineWidth=.7;ctx.stroke();
      }
      if(pointer.active){
        const dx=pointer.x-cx,dy=pointer.y-cy;
        const dist=Math.hypot(dx,dy);
        if(dist<radius*2.6){
          ctx.beginPath();ctx.arc(pointer.x,pointer.y,7+Math.sin(time*8)*1.5,0,Math.PI*2);
          ctx.strokeStyle='rgba(190,236,242,.45)';ctx.lineWidth=.8;ctx.stroke();
        }
      }
      if(!reduced || points.length) raf=requestAnimationFrame(draw);
    };
    draw();
    return ()=>{cancelAnimationFrame(raf);window.removeEventListener('resize',resize);window.removeEventListener('pointermove',onMove);window.removeEventListener('pointerdown',onDown);window.removeEventListener('pointerleave',onLeave);};
  }, []);

  return (
    <main className="cosmic-intro liquid-intro">
      <canvas ref={canvasRef} className="liquid-intro-canvas" aria-hidden="true" />
      <div className="liquid-intro-grain" aria-hidden="true" />
      <div className="liquid-intro-wordmark-wrap">
        <button className="liquid-intro-wordmark" onClick={() => enterRef.current()} aria-label="Enter BTrade workspace">
          <span className="liquid-serif">B</span><span className="liquid-sans">T</span><span className="liquid-italic">R</span><span className="liquid-sans">A</span><span className="liquid-serif liquid-italic">D</span><span className="liquid-sans">E</span>
        </button>
        <p className="liquid-intro-quote">Clarity begins where uncertainty ends.</p>
      </div>
      <button className="liquid-intro-enter" onClick={() => enterRef.current()} aria-label="Enter workspace">
        <span className="liquid-intro-enter-line" /> ENTER WORKSPACE <span className="liquid-intro-enter-line" />
      </button>
      <div className="liquid-intro-index" aria-hidden="true">BTRADE <i /> MARKET INTELLIGENCE</div>
    </main>
  );
}
