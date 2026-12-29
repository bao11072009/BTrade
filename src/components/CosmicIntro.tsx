import EtchedAccretion from "./EtchedAccretion";

export default function CosmicIntro({onEnter}:{onEnter:()=>void}){
 return <main className="cosmic-intro">
  <EtchedAccretion className="intro-accretion" intensity={1.18} interactive/>
  <div className="etched-intro-shade"/>
  <section className="etched-intro-content">
   <div className="etched-intro-kicker">BTRADE · MARKET INTELLIGENCE</div>
   <h1>Nothing <em>escapes</em><br/>the horizon.</h1>
   <p>“Find clarity where uncertainty begins.”</p>
   <button onClick={onEnter}>ENTER WORKSPACE <span>↗</span></button>
   <div className="etched-intro-brand"><i>B</i><span>BTRADE</span></div>
  </section>
 </main>;
}
