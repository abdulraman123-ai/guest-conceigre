import Link from "next/link";

const features = [
  { number: "01", title: "One clear request inbox", copy: "See guest requests in one place, then move each one from new to in progress to done." },
  { number: "02", title: "Answers your team controls", copy: "Publish verified hotel information so guests can find the details they need." },
  { number: "03", title: "A front desk in every room", copy: "Create a QR code for each room and give guests a simple mobile-friendly portal." },
  { number: "04", title: "A grounded AI concierge", copy: "For your own hotel workspace, let guests ask questions answered from approved information. Unknown details go back to reception." }
];

export default function HomePage() {
  return (
    <main className="market-shell">
      <div className="market-aurora" aria-hidden="true" />
      <div className="market-orbit market-orbit-one" aria-hidden="true" />
      <div className="market-orbit market-orbit-two" aria-hidden="true" />
      <nav className="market-nav">
        <Link href="/" className="market-brand"><span>G</span><b>guestloop</b></Link>
        <div className="market-nav-links">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
        </div>
        <Link href="/workspace" className="market-nav-cta">Open workspace <span>↗</span></Link>
      </nav>

      <section className="market-hero">
        <div className="market-hero-copy">
          <div className="market-kicker"><i /> THE DIGITAL GUEST DESK FOR INDEPENDENT HOTELS</div>
          <h1>Better stays.<br /><em>Less front-desk friction.</em></h1>
          <p>Give guests a simple place to find hotel information, ask questions and send requests — while your team keeps everything organised.</p>
          <div className="market-actions">
            <Link href="/workspace" className="market-primary">Create your hotel workspace <span>↗</span></Link>
            <a href="#features" className="market-secondary">Explore the features <span>↓</span></a>
          </div>
          <div className="market-proof">
            <span><i /> Guest requests in one inbox</span>
            <span><i /> Hotel-approved answers</span>
            <span><i /> Room QR codes</span>
          </div>
        </div>

        <div className="market-preview" aria-label="GuestLoop workspace preview">
          <div className="preview-window">
            <div className="preview-top"><div className="preview-dots"><i/><i/><i/></div><span>GUESTLOOP / WORKSPACE</span><b>SAMPLE PREVIEW</b></div>
            <div className="preview-main">
              <aside className="preview-side"><div className="preview-mark">G</div><b>guestloop</b><small>HOTEL OPERATIONS</small><div className="preview-nav active">▦　Overview</div><div className="preview-nav">▤　Guest requests</div><div className="preview-nav">✧　AI concierge</div><div className="preview-nav">▥　Knowledge base</div><div className="preview-nav">▧　QR codes</div></aside>
              <div className="preview-content"><small>YOUR HOTEL AT A GLANCE</small><h2>Good morning<span>.</span></h2><p>Here's your guest experience today.</p><div className="preview-stats"><div><small>OPEN REQUESTS</small><b>Inbox</b><i className="preview-bar bar-a"/></div><div><small>NEW REQUESTS</small><b>FAQs</b><i className="preview-bar bar-b"/></div><div><small>COMPLETED</small><b>QR</b><i className="preview-bar bar-c"/></div></div><div className="preview-request"><div className="preview-request-head"><b>Example request inbox</b><small>ILLUSTRATIVE DATA</small></div><div><span className="preview-icon">✦</span><span><b>Extra towels</b><small>Room 204 · Guest request</small></span><em>New</em></div><div><span className="preview-icon violet">⌁</span><span><b>Late checkout</b><small>Room 108 · Guest request</small></span><em className="in-progress">In progress</em></div></div></div>
            </div>
          </div>
          <div className="preview-float preview-float-top"><span>✧</span><div><b>Guest concierge</b><small>Powered by hotel-approved facts</small></div></div>
          <div className="preview-float preview-float-bottom"><span>✓</span><div><b>Request received</b><small>Delivered to the hotel inbox</small></div></div>
        </div>
      </section>

      <section className="market-feature-strip">
        <span>ONE WORKSPACE</span><i/><span>GUEST-FRIENDLY</span><i/><span>HOTEL-CONTROLLED INFORMATION</span><i/><span>QR-READY</span>
      </section>

      <section className="market-section" id="features">
        <div className="market-section-heading"><div className="market-kicker">LESS CHAOS. MORE CLARITY.</div><h2>Everything your guest desk needs.<em> Nothing it doesn't.</em></h2><p>Keep the information guests need close, and give your team a clear view of what needs attention.</p></div>
        <div className="market-feature-grid">
          {features.map((feature) => <article className="market-feature-card" key={feature.number}><small>{feature.number}</small><div className="market-feature-icon">{["☷","✳","▦","✧"][Number(feature.number)-1]}</div><h3>{feature.title}</h3><p>{feature.copy}</p><span className="market-card-line"/></article>)}
        </div>
      </section>

      <section className="market-how" id="how-it-works">
        <div><div className="market-kicker">GET STARTED WITHOUT A COMPLEX SETUP</div><h2>Your hotel.<br/><em>Your information.</em></h2><p>Create a workspace, add the facts your team has approved, then publish a guest page and generate QR codes for your rooms.</p><Link href="/workspace" className="market-primary">Set up your workspace <span>↗</span></Link></div>
        <div className="market-steps"><div><span>01</span><section><b>Create a workspace</b><p>Add your hotel's name, contact details and stay information.</p></section></div><div><span>02</span><section><b>Add verified answers</b><p>Keep published guest information under your team's control.</p></section></div><div><span>03</span><section><b>Publish and share</b><p>Share the guest portal and place QR codes where guests need them.</p></section></div></div>
      </section>

      <section className="market-final-cta"><div className="market-kicker">YOUR NEXT GUEST DESK STARTS HERE</div><h2>Make every stay<br/><em>feel better organised.</em></h2><Link href="/workspace" className="market-primary">Open GuestLoop <span>↗</span></Link><p>Start by creating your hotel workspace. Add real details before sharing the guest portal.</p></section>
      <footer className="market-footer"><Link href="/" className="market-brand"><span>G</span><b>guestloop</b></Link><small>HOTEL OPERATIONS · A CLEARER GUEST EXPERIENCE</small><Link href="/workspace">Workspace ↗</Link></footer>
    </main>
  );
}
