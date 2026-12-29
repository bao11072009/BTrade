import PlasmaWeb from "./PlasmaWeb";

export default function CosmicIntro({onEnter}:{onEnter:()=>void}){
 return <main className="cosmic-intro">
  <PlasmaWeb/>
  <div className="cosmic-vignette"/>
  <section className="cosmic-content">
   <div className="cosmic-kicker">A NEW PERSPECTIVE ON THE MARKETS</div>
   <h1>Beyond<br/><span>the noise.</span></h1>
   <p className="cosmic-quote">“In the vastness of uncertainty, find your own direction.”</p>
   <button onClick={onEnter}>ENTER THE EXPERIENCE <span>↗</span></button>
   <div className="cosmic-brand"><span className="cosmic-brand-mark">B</span><span>BTRADE</span></div>
  </section>
 </main>;
}
