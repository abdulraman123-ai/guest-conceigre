import Link from "next/link";

const features = [
  { number: "01", title: "Room QR guest portal", text: "Give every room or shared area its own QR code. Guests scan it to open your hotel's published information, concierge and request form." },
  { number: "02", title: "Your hotel's own AI concierge", text: "Connect a separate Google Gemini API key for each hotel. Answers are grounded in that hotel's saved profile, services and approved FAQs." },
  { number: "03", title: "Guest request inbox", text: "Guests can request housekeeping, assistance or other services. Your team receives requests in its private hotel workspace." },
  { number: "04", title: "One workspace for the team", text: "Owners, admins and staff get separate accounts with hotel-scoped permissions, an activity inbox and service controls." },
];

const plans = [
  { name: "Free", price: "₦0", detail: "30 AI messages / month", seats: "1 team member", current: true },
  { name: "Starter", price: "₦15,000", detail: "750 AI messages / month", seats: "3 team members" },
  { name: "Growth", price: "₦35,000", detail: "3,000 AI messages / month", seats: "10 team members", popular: true },
  { name: "Scale", price: "₦75,000", detail: "10,000 AI messages / month", seats: "25 team members" },
];

export default function HomePage() {
  return (
    <main className="marketing-shell">
      <div className="marketing-nav-wrap">
        <nav className="marketing-nav">
          <Link className="marketing-brand" href="/"><span>G</span><b>guestloop</b></Link>
          <div className="marketing-nav-links">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <a href="#plans">Plans</a>
          </div>
          <Link className="marketing-nav-cta" href="/workspace">Open workspace</Link>
        </nav>
      </div>

      <section className="marketing-hero">
        <div className="marketing-hero-copy">
          <div className="marketing-eyebrow"><span></span> HOTEL GUEST OPERATIONS</div>
          <h1>Make every guest request feel <em>effortless.</em></h1>
          <p>GuestLoop brings your hotel's QR guest portal, digital concierge, service requests and staff workspace together in one simple system.</p>
          <div className="marketing-hero-actions">
            <Link className="marketing-primary" href="/workspace">Create your hotel workspace</Link>
            <a className="marketing-secondary" href="#how-it-works">See how it works</a>
          </div>
          <div className="marketing-trust-line">
            <span>Hotel-specific information</span>
            <span>Separate owner accounts</span>
            <span>Works on phones and laptops</span>
          </div>
        </div>

        <div className="marketing-product-stage" aria-label="GuestLoop product feature illustration">
          <div className="marketing-stage-glow"></div>
          <div className="marketing-phone">
            <div className="marketing-phone-top"><span>GUESTLOOP</span><i></i></div>
            <div className="marketing-phone-welcome"><small>YOUR HOTEL, CONNECTED</small><b>A better stay starts here.</b><p>Hotel information and help, one scan away.</p></div>
            <div className="marketing-guest-features">
              <div><span>01</span><b>Hotel information</b><small>Only details your team publishes</small></div>
              <div><span>02</span><b>Concierge chat</b><small>Connected to this hotel's Gemini account</small></div>
              <div><span>03</span><b>Send a request</b><small>Delivered to your team's inbox</small></div>
            </div>
            <div className="marketing-phone-note"><b>Your hotel's real guest portal</b><span>Room QR codes are generated in your workspace</span></div>
          </div>
          <div className="marketing-stage-card stage-card-chat"><span className="stage-card-icon">✦</span><div><b>Hotel concierge</b><small>Uses your approved hotel information</small></div><span className="stage-live-dot"></span></div>
          <div className="marketing-stage-card stage-card-request"><span className="stage-card-icon">✓</span><div><b>Guest request inbox</b><small>Your hotel team manages requests here</small></div></div>
          <div className="marketing-stage-label">YOUR HOTEL, IN ONE PLACE</div>
        </div>
      </section>

      <section className="marketing-proof-strip">
        <span>ONE QR CODE</span><b></b><span>YOUR HOTEL'S GEMINI KEY</span><b></b><span>PRIVATE TEAM WORKSPACE</span><b></b><span>MONTHLY PLANS</span>
      </section>

      <section className="marketing-section" id="features">
        <div className="marketing-section-heading">
          <div className="marketing-eyebrow">MADE FOR EVERYDAY HOTEL OPERATIONS</div>
          <h2>Everything your guest needs.<br/><em>Everything your team needs.</em></h2>
          <p>Bring guest-facing service and hotel operations into one connected workflow.</p>
        </div>
        <div className="marketing-feature-grid">
          {features.map(feature=><article className="marketing-feature-card" key={feature.number}>
            <small>{feature.number}</small><h3>{feature.title}</h3><p>{feature.text}</p>
          </article>)}
        </div>
      </section>

      <section className="marketing-how" id="how-it-works">
        <div className="marketing-how-copy">
          <div className="marketing-eyebrow">HOW GUESTLOOP WORKS</div>
          <h2>Set up the hotel once.<br/><em>Keep the service moving.</em></h2>
          <p>Each hotel owner creates a separate account, adds real property information, connects that hotel's own Gemini key and publishes a guest portal.</p>
          <Link className="marketing-primary" href="/workspace">Set up a hotel</Link>
        </div>
        <div className="marketing-steps">
          <div><span>1</span><section><b>Create a hotel workspace</b><p>The owner manages their hotel in a private account. Teammates receive role-based access.</p></section></div>
          <div><span>2</span><section><b>Add verified hotel information</b><p>Save contact details, Wi-Fi, check-in information, services and approved answers. GuestLoop does not invent missing facts.</p></section></div>
          <div><span>3</span><section><b>Connect the hotel's Gemini key</b><p>Every property uses its own Google AI Studio key, encrypted before it is stored.</p></section></div>
          <div><span>4</span><section><b>Publish and print room QR codes</b><p>Guests scan the code to open the real portal, chat with the concierge and send service requests.</p></section></div>
        </div>
      </section>

      <section className="marketing-plans" id="plans">
        <div className="marketing-section-heading">
          <div className="marketing-eyebrow">SIMPLE MONTHLY PLANS</div>
          <h2>Start small.<br/><em>Grow when you need to.</em></h2>
          <p>Each property has its own plan, AI allowance, team-seat limit and property limit.</p>
        </div>
        <div className="marketing-plan-grid">
          {plans.map(plan=><article className={"marketing-plan-card"+(plan.popular?" is-popular":"")} key={plan.name}>
            {plan.popular&&<span className="marketing-plan-ribbon">POPULAR</span>}
            <h3>{plan.name}</h3><div className="marketing-plan-price">{plan.price}<span>/ month</span></div>
            <p>{plan.detail}</p><p>{plan.seats}</p>
            <Link href="/workspace">{plan.name==="Free"?"Start free":"Request a setup invoice"}</Link>
          </article>)}
        </div>
        <small className="marketing-plan-note">Each hotel connects its own Google Gemini API key. Paid hotels receive an agreed one-time setup invoice, then pay monthly maintenance by Nigerian bank transfer. Service is extended after the transfer is verified.</small>
      </section>

      <section className="marketing-final-cta">
        <div className="marketing-eyebrow">READY WHEN YOUR HOTEL IS</div>
        <h2>Give your guests one easier way to get help.</h2>
        <p>Set up your real hotel information, connect its Gemini key and publish the first room QR code.</p>
        <Link className="marketing-primary" href="/workspace">Open GuestLoop workspace</Link>
      </section>

      <footer className="marketing-footer"><Link className="marketing-brand" href="/"><span>G</span><b>guestloop</b></Link><span>Hotel guest operations · Mobile and desktop</span><Link href="/workspace">Owner sign in</Link></footer>
    </main>
  );
}
