"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

type Hotel = {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;
  contact_email: string | null;
  website: string | null;
  description: string | null;
  checkin_time: string | null;
  checkout_time: string | null;
  wifi_name: string | null;
  wifi_password_public: string | null;
  is_published: boolean;
};
type Service = {
  id: string;
  name: string;
  category: string;
  description: string;
  availability: string | null;
  contact_phone: string | null;
  contact_email: string | null;
};
type Faq = { id: string; question: string; answer: string };

const normaliseUrl = (value: string) =>
  /^https?:\/\//i.test(value) ? value : "https://" + value;

const telLink = (value: string) => "tel:" + value.replace(/[^+0-9]/g, "");

export default function HotelInformationSite() {
  const { slug } = useParams<{ slug: string }>();
  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const db = getSupabase();
        const { data: property, error: propertyError } = await db
          .from("guestloop_hotels")
          .select("id,name,slug,address,city,country,phone,contact_email,website,description,checkin_time,checkout_time,wifi_name,wifi_password_public,is_published")
          .eq("slug", slug)
          .eq("is_published", true)
          .maybeSingle();

        if (propertyError) throw propertyError;
        if (!property) throw new Error("This hotel information page is not available yet.");

        const [serviceResult, faqResult] = await Promise.all([
          db.from("guestloop_services")
            .select("id,name,category,description,availability,contact_phone,contact_email")
            .eq("hotel_id", property.id)
            .eq("is_public", true)
            .order("sort_order")
            .limit(100),
          db.from("guestloop_faqs")
            .select("id,question,answer")
            .eq("hotel_id", property.id)
            .eq("is_public", true)
            .order("sort_order")
            .limit(100),
        ]);

        if (serviceResult.error) throw serviceResult.error;
        if (faqResult.error) throw faqResult.error;

        if (active) {
          setHotel(property as Hotel);
          setServices((serviceResult.data || []) as Service[]);
          setFaqs((faqResult.data || []) as Faq[]);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load this hotel's information.");
      } finally {
        if (active) setLoading(false);
      }
    }
    if (slug) void load();
    return () => { active = false; };
  }, [slug]);

  const location = useMemo(
    () => hotel ? [hotel.address, hotel.city, hotel.country].filter(Boolean).join(", ") : "",
    [hotel]
  );
  const mapUrl = location
    ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(location)
    : "";

  if (loading) {
    return <main className="hotel-site-state"><div className="hotel-site-glow" /><div className="hotel-site-loading-mark">H</div><p>Preparing the hotel guide…</p></main>;
  }

  if (!hotel || error) {
    return (
      <main className="hotel-site-state">
        <div className="hotel-site-glow" />
        <div className="hotel-site-state-card">
          <span className="hotel-site-monogram">H</span>
          <p className="hotel-site-eyebrow">HOTEL INFORMATION</p>
          <h1>Details worth knowing<span>.</span></h1>
          <p>{error || "This hotel page could not be found."}</p>
          <a href="/">GuestLoop home ↗</a>
        </div>
      </main>
    );
  }

  return (
    <main className="hotel-site">
      <div className="hotel-site-backdrop" aria-hidden="true" />
      <div className="hotel-site-orbit hotel-site-orbit-one" aria-hidden="true" />
      <div className="hotel-site-orbit hotel-site-orbit-two" aria-hidden="true" />

      <header className="hotel-site-nav">
        <a className="hotel-site-brand" href="#top">
          <span className="hotel-site-brand-mark">H</span>
          <span><b>{hotel.name}</b><small>OFFICIAL HOTEL INFORMATION</small></span>
        </a>
        <nav aria-label="Hotel information">
          <a href="#about">About</a>
          <a href="#services">Facilities</a>
          <a href="#essentials">Stay details</a>
          <a href="#contact">Contact</a>
        </nav>
        <a className="hotel-site-nav-cta" href={"/guest/" + hotel.slug}>Guest desk <span>↗</span></a>
      </header>

      <section className="hotel-site-hero" id="top">
        <div className="hotel-site-hero-copy">
          <div className="hotel-site-eyebrow"><i /> HOTEL INFORMATION · {hotel.city || hotel.country || "WELCOME"}</div>
          <h1>Welcome to<br /><em>{hotel.name}.</em></h1>
          <p>{hotel.description || "A comfortable place to stay. Find the essential information for your visit, explore the facilities and contact the hotel team."}</p>
          <div className="hotel-site-hero-actions">
            <a className="hotel-site-primary" href="#essentials">Explore your stay <span>↓</span></a>
            <a className="hotel-site-secondary" href={"/guest/" + hotel.slug}>Open guest desk ↗</a>
          </div>
          {location && <a className="hotel-site-location" href={mapUrl} target="_blank" rel="noreferrer"><span>⌖</span>{location}<b>↗</b></a>}
        </div>
        <div className="hotel-site-hero-art" aria-label="Decorative hotel welcome illustration">
          <div className="hotel-site-art-halo" />
          <div className="hotel-site-art-card">
            <div className="hotel-site-art-top"><span>YOUR STAY</span><i>✳</i></div>
            <div className="hotel-site-art-arch"><div className="hotel-site-art-sun" /><div className="hotel-site-art-window" /></div>
            <div className="hotel-site-art-bottom"><span>{hotel.city || "A WARM WELCOME"}</span><b>01 / 04</b></div>
          </div>
          <div className="hotel-site-float hotel-site-float-top"><span>✧</span><div><b>All the essentials</b><small>In one simple place</small></div></div>
          <div className="hotel-site-float hotel-site-float-bottom"><span>✓</span><div><b>Here to help</b><small>Connect with reception</small></div></div>
        </div>
      </section>

      <section className="hotel-site-ribbon" aria-label="Hotel details">
        <div><small>CHECK-IN</small><b>{hotel.checkin_time || "Contact reception"}</b></div>
        <i />
        <div><small>CHECK-OUT</small><b>{hotel.checkout_time || "Contact reception"}</b></div>
        <i />
        <div><small>LOCATION</small><b>{hotel.city || hotel.country || "See contact details"}</b></div>
        <i />
        <div><small>GUEST SUPPORT</small><b>{hotel.phone ? "Phone available" : "Contact by email"}</b></div>
      </section>

      <section className="hotel-site-section hotel-site-about" id="about">
        <div className="hotel-site-section-intro">
          <p className="hotel-site-eyebrow">A LITTLE ABOUT US</p>
          <h2>A stay shaped<br /><em>around you.</em></h2>
        </div>
        <div className="hotel-site-about-copy">
          <p>{hotel.description || hotel.name + " welcomes you. Use this page to find practical details about the property, its published facilities and the best way to reach the hotel team."}</p>
          <div className="hotel-site-about-rule" />
          <div className="hotel-site-about-links">
            {hotel.website && <a href={normaliseUrl(hotel.website)} target="_blank" rel="noreferrer">Official external website ↗</a>}
            <a href={"/guest/" + hotel.slug}>Digital guest desk ↗</a>
          </div>
        </div>
      </section>

      <section className="hotel-site-facilities" id="services">
        <div className="hotel-site-section-heading">
          <div><p className="hotel-site-eyebrow">DISCOVER THE PROPERTY</p><h2>Facilities &amp; services<span>.</span></h2></div>
          <p>Explore the services the hotel team has chosen to share with guests.</p>
        </div>
        {services.length ? (
          <div className="hotel-site-service-grid">
            {services.map((service, index) => (
              <article className="hotel-site-service-card" key={service.id}>
                <div className="hotel-site-service-card-top"><span>{String(index + 1).padStart(2, "0")}</span><small>{service.category.toUpperCase()}</small></div>
                <div className="hotel-site-service-icon">{service.category === "Dining" ? "✳" : service.category === "Wellness" ? "◌" : service.category === "Transport" ? "↗" : service.category === "Housekeeping" ? "✧" : service.category === "Reception" ? "⌂" : "◇"}</div>
                <h3>{service.name}</h3>
                <p>{service.description}</p>
                {service.availability && <div className="hotel-site-service-availability"><span>AVAILABILITY</span><b>{service.availability}</b></div>}
                <div className="hotel-site-service-actions">
                  {service.contact_phone && <a href={telLink(service.contact_phone)}>Call ↗</a>}
                  {service.contact_email && <a href={"mailto:" + service.contact_email}>Email ↗</a>}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="hotel-site-empty"><span>✧</span><div><b>Hotel facilities will appear here.</b><p>The hotel team hasn't published its facilities directory yet.</p></div></div>
        )}
      </section>

      <section className="hotel-site-essentials" id="essentials">
        <div className="hotel-site-essentials-copy">
          <p className="hotel-site-eyebrow">BEFORE YOU ARRIVE</p>
          <h2>The details<br /><em>that matter.</em></h2>
          <p>Keep these practical details close during your stay. For anything not listed here, the hotel team can help.</p>
          <a href={"/guest/" + hotel.slug} className="hotel-site-primary">Open the digital guest desk ↗</a>
        </div>
        <div className="hotel-site-essentials-grid">
          <article><span>01</span><small>CHECK-IN</small><b>{hotel.checkin_time || "Ask reception"}</b><p>Your arrival time.</p></article>
          <article><span>02</span><small>CHECK-OUT</small><b>{hotel.checkout_time || "Ask reception"}</b><p>Your departure time.</p></article>
          <article><span>03</span><small>WI-FI NETWORK</small><b>{hotel.wifi_name || "Ask reception"}</b><p>Connect to the hotel's network.</p></article>
          <article><span>04</span><small>WI-FI PASSWORD</small><b>{hotel.wifi_password_public || "Ask reception"}</b><p>{hotel.wifi_password_public ? "Published by the hotel." : "Available from reception."}</p></article>
        </div>
      </section>

      <section className="hotel-site-faq" id="faq">
        <div className="hotel-site-section-heading">
          <div><p className="hotel-site-eyebrow">GOOD TO KNOW</p><h2>Helpful answers<span>.</span></h2></div>
          <p>Answers published by the hotel team. For another question, open the digital guest desk.</p>
        </div>
        {faqs.length ? (
          <div className="hotel-site-faq-list">
            {faqs.map(faq => <details key={faq.id}><summary>{faq.question}<i>＋</i></summary><p>{faq.answer}</p></details>)}
          </div>
        ) : <div className="hotel-site-empty"><span>✳</span><div><b>Questions and answers will appear here.</b><p>The hotel team hasn't published its information list yet.</p></div></div>}
      </section>

      <section className="hotel-site-contact" id="contact">
        <div className="hotel-site-contact-copy">
          <p className="hotel-site-eyebrow">WE WOULD LOVE TO HEAR FROM YOU</p>
          <h2>Need to reach<br /><em>the hotel?</em></h2>
          <p>Get in touch with the hotel team for reservations, directions or any other information about your visit.</p>
          <a className="hotel-site-primary" href={"/guest/" + hotel.slug}>Visit the guest desk ↗</a>
        </div>
        <div className="hotel-site-contact-card">
          {location && <div><small>ADDRESS</small><b>{location}</b>{mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer">Get directions ↗</a>}</div>}
          {hotel.phone && <div><small>PHONE</small><b>{hotel.phone}</b><a href={telLink(hotel.phone)}>Call the hotel ↗</a></div>}
          {hotel.contact_email && <div><small>EMAIL</small><b>{hotel.contact_email}</b><a href={"mailto:" + hotel.contact_email}>Send an email ↗</a></div>}
          {hotel.website && <div><small>WEBSITE</small><b>{hotel.website}</b><a href={normaliseUrl(hotel.website)} target="_blank" rel="noreferrer">Visit external website ↗</a></div>}
          {!location && !hotel.phone && !hotel.contact_email && !hotel.website && <p>Hotel contact details will appear here once the workspace profile is completed.</p>}
        </div>
      </section>

      <footer className="hotel-site-footer">
        <a className="hotel-site-brand" href="#top"><span className="hotel-site-brand-mark">H</span><span><b>{hotel.name}</b><small>OFFICIAL HOTEL INFORMATION</small></span></a>
        <span>INFORMATION PUBLISHED BY THE HOTEL</span>
        <a href={"/guest/" + hotel.slug}>DIGITAL GUEST DESK ↗</a>
      </footer>
    </main>
  );
}
