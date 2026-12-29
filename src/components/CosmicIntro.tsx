import EtchedAccretion from "./EtchedAccretion";

export default function CosmicIntro({ onEnter }: { onEnter: () => void }) {
  return (
    <main className="cosmic-intro slhtte-inspired-intro">
      <EtchedAccretion className="intro-accretion" intensity={1.22} interactive />
      <div className="intro-atmosphere" aria-hidden="true" />
      <section className="intro-wordmark-wrap">
        <button className="intro-wordmark" onClick={onEnter} aria-label="Enter BTrade workspace">
          <span className="wm-serif">B</span>
          <span className="wm-sans">T</span>
          <span className="wm-italic">R</span>
          <span className="wm-sans">A</span>
          <span className="wm-serif wm-italic">D</span>
          <span className="wm-sans">E</span>
        </button>
        <p className="intro-quote">Clarity begins where uncertainty ends.</p>
      </section>
      <div className="intro-enter-hint" aria-hidden="true"><span /> CLICK TO ENTER</div>
    </main>
  );
}
