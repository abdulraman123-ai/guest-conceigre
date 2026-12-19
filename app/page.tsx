"use client";
import { FormEvent, useEffect, useState } from "react";
type Lang = "EN" | "TR";
type Message = { from: "bot" | "user"; text: string };
const copy = {
 EN: {
  nav:["Stay","Rooms","The neighbourhood","Contact"],book:"Request a stay",eyebrow:"A thoughtful stay in Istanbul",title:<>A little space<br/>to feel <i>elsewhere.</i></>,intro:"A boutique hotel in Beyoğlu, Istanbul. Explore the rooms and contact the hotel directly for confirmed details and reservations.",explore:"Explore the stay",location:"Find us",proof:["Beyoğlu, Istanbul","A considered, intimate stay","A team here to help"],aboutEy:"The feeling of staying",aboutTitle:"A softer side of the city.",aboutText:"Sometimes is a place to pause between the energy of Istanbul and the comfort of somewhere that feels your own. Thoughtful details, a welcoming team and a neighbourhood worth wandering.",features:[["01","A warm welcome","A 24-hour front desk is listed for the property. Contact the hotel directly for assistance."],["02","A slower morning","Continental breakfast is listed for the property. Confirm current service and whether it is included in your rate."],["03","The city, close by","Step outside into Beyoğlu's cafés, galleries, streets and late-night energy."]],roomsTitle:"Find your kind of room",roomsIntro:"A simple, considered place to return to after a day in the city.",roomNames:["Superior Double","Superior Twin","Economy Double"],roomDesc:"Room details, photographs, rates and availability should be confirmed directly with the hotel.",neighbour:"Just around the corner",neighbourTitle:"In the middle of it all.",neighbourText:"Sometimes Hotel is located in Beyoğlu, Istanbul. Use the address below for directions and contact the hotel for current guest information.",faqTitle:"A few useful things",faqs:[["When can I check in and out?","Check-in is from 14:00 and check-out is by 11:00."],["Is Wi-Fi available?","Yes, complimentary Wi-Fi is available for guests."],["Do you offer airport transfers?","Hotel listings mention airport shuttle service. Contact the hotel directly to confirm availability, arrangements and any charges."],["Is the front desk open overnight?","Yes, the front desk is available 24 hours a day."],["Is breakfast included?","Continental breakfast is offered. Please confirm whether it is included in your selected rate."],["How can I check room availability?","Call reception directly. This demonstration does not connect to live room inventory."]],contactEy:"Your Istanbul stay starts here",contactTitle:"Have a question? We're here.",contactText:"Talk to our team about rooms, directions or the details that make a stay feel right.",call:"Call reception",formTitle:"Send a stay enquiry",name:"Your name",email:"Email address",phone:"Phone number",checkin:"Check-in",checkout:"Check-out",guests:"Guests",room:"Room preference",message:"Anything else we should know?",send:"Prepare enquiry",formHint:"This demo prepares an enquiry summary on your device. It does not check availability or send a booking automatically.",chat:"Ask the concierge",chatTitle:"Sometimes Concierge",chatSub:"A little help for your stay",chatWelcome:"Hello. I’m a demo guest guide. Please confirm hotel services and arrangements directly with the property.",placeholder:"Ask a question…",sendChat:"Send",demo:"Interactive demo · Not connected to live hotel systems",footer:"Unofficial concept demonstration only. Not the hotel’s official website and not affiliated with or approved by Sometimes Hotel. All details and reservations must be confirmed directly with the hotel.",copied:"Enquiry summary copied. Please call reception to share it.",unknown:"I don't have confirmed information about that. Please contact reception on +90 212 292 08 08 and our team will be happy to help.",close:"Close"
 },
 TR: {
  nav:["Konaklama","Odalar","Çevre","İletişim"],book:"Konaklama talebi",eyebrow:"İstanbul'da keyifli bir konaklama",title:<>Kendinize<br/>ait bir <i>yer.</i></>,intro:"Beyoğlu'nun kalbinde, sakin ve karakterli bir butik konaklama. Şehri keşfedin, kendinizi evinizde hissedin.",explore:"Otelimizi keşfedin",location:"Bizi bulun",proof:["Beyoğlu, İstanbul","Özenli ve samimi konaklama","Size yardımcı olmaya hazır ekip"],aboutEy:"Konaklama hissi",aboutTitle:"Şehrin daha sakin yüzü.",aboutText:"Sometimes, İstanbul'un enerjisi ile kendinizi evinizde hissedeceğiniz bir yerin konforu arasında nefes alabileceğiniz bir mekân. Özenli detaylar, misafirperver bir ekip ve keşfedilmeyi bekleyen bir mahalle.",features:[["01","Sıcak karşılama","Konaklamanızı kolaylaştırmak için 24 saat hizmet veren resepsiyon ve samimi ekip."],["02","Keyifli sabahlar","Güne sakin başlamanız için kontinental kahvaltı."],["03","Şehrin yanı başında","Beyoğlu'nun kafeleri, galerileri, sokakları ve gece hayatı hemen yanı başınızda."]],roomsTitle:"Size uygun odayı bulun",roomsIntro:"Şehirde geçen bir günün ardından dönmek isteyeceğiniz konforlu bir alan.",roomNames:["Superior Double","Superior Twin","Economy Double"],roomDesc:"İstanbul'u keşfetmek için konforlu bir başlangıç noktası. Güncel fiyatlar, oda detayları ve müsaitlik için resepsiyonla iletişime geçin.",neighbour:"Hemen yanı başınızda",neighbourTitle:"Her şeyin merkezinde.",neighbourText:"Beyoğlu'nda bulunan Sometimes Hotel, İstanbul'un merkezini kolayca keşfetmenizi sağlar. Yerel öneriler, yol tarifi ve günlük planınız için ekibimize danışın.",faqTitle:"Bilmeniz faydalı olabilir",faqs:[["Giriş ve çıkış saatleri nedir?","Giriş 14:00'ten itibaren, çıkış ise 11:00'e kadardır."],["Wi-Fi mevcut mu?","Evet, misafirler için ücretsiz Wi-Fi sunulmaktadır."],["Havalimanı transferi var mı?","Ek ücret karşılığında havalimanı transferi sunulabilir. Düzenlemeleri ve fiyatı teyit etmek için resepsiyonla iletişime geçin."],["Resepsiyon gece açık mı?","Evet, resepsiyon 24 saat hizmet vermektedir."],["Kahvaltı fiyata dahil mi?","Kontinental kahvaltı sunulmaktadır. Seçtiğiniz fiyat planına dahil olup olmadığını lütfen teyit edin."],["Oda müsaitliğini nasıl öğrenebilirim?","Lütfen doğrudan resepsiyonu arayın. Bu demo canlı oda müsaitliği sistemine bağlı değildir."]],contactEy:"İstanbul konaklamanız burada başlıyor",contactTitle:"Sorunuz mu var? Buradayız.",contactText:"Odalar, ulaşım veya konaklamanızı güzelleştirecek detaylar için ekibimizle görüşün.",call:"Resepsiyonu arayın",formTitle:"Konaklama talebi gönderin",name:"Adınız",email:"E-posta adresi",phone:"Telefon numarası",checkin:"Giriş tarihi",checkout:"Çıkış tarihi",guests:"Misafir sayısı",room:"Oda tercihi",message:"Eklemek istediğiniz bir şey var mı?",send:"Talep özeti oluştur",formHint:"Bu demo cihazınızda bir talep özeti oluşturur. Müsaitlik kontrolü yapmaz veya otomatik rezervasyon göndermez.",chat:"Danışmana sorun",chatTitle:"Sometimes Danışman",chatSub:"Konaklamanız için küçük bir yardım",chatWelcome:"Merhaba. Ben demo misafir rehberiyim. Otel hizmetlerini ve düzenlemeleri doğrudan işletmeyle teyit edin.",placeholder:"Bir soru sorun…",sendChat:"Gönder",demo:"Etkileşimli demo · Canlı otel sistemine bağlı değildir",footer:"Yalnızca bağımsız konsept demosudur. Otelin resmî web sitesi değildir; Sometimes Hotel ile bağlantılı veya otel tarafından onaylanmış değildir. Tüm bilgiler ve rezervasyonlar doğrudan otelle teyit edilmelidir.",copied:"Talep özeti kopyalandı. Lütfen resepsiyonu arayarak paylaşın.",unknown:"Bu konuda teyit edilmiş bilgim yok. +90 212 292 08 08 numarasından resepsiyonla iletişime geçebilirsiniz.",close:"Kapat"
 }
};
const answers = {
 EN: [
  {keys:["check in","check-in","checkin","arrival"],text:"Check-in is from 14:00. If you expect to arrive earlier, please contact reception to confirm whether early check-in is possible."},
  {keys:["check out","checkout","check-out","departure"],text:"Check-out is by 11:00."},
  {keys:["wifi","wi-fi","internet"],text:"Complimentary Wi-Fi is available for guests."},
  {keys:["breakfast","food","morning"],text:"Continental breakfast is offered. Please confirm with reception whether it is included in your selected rate."},
  {keys:["airport","transfer","shuttle","taxi"],text:"Hotel listings mention airport shuttle service. Contact the hotel directly to confirm availability, arrangements and any charges."},
  {keys:["address","location","where","directions","find"],text:"Sometimes Hotel is at Katip Mustafa Çelebi Mahallesi, Anadolu Sokak No: 6, Beyoğlu, Istanbul, Türkiye."},
  {keys:["phone","call","contact","number"],text:"You can reach reception at +90 212 292 08 08."},
  {keys:["front desk","reception","24 hour","24-hour"],text:"The front desk is available 24 hours a day."},
  {keys:["room","rooms","superior","twin","double"],text:"The published room categories include Superior Double, Superior Twin and Economy Double. Please contact reception for details and current availability."},
  {keys:["price","cost","rate","available","availability","book","reservation"],text:"I can't check live availability or rates. Please call +90 212 292 08 08 or send a stay enquiry using the form on this page."}
 ],
 TR: [
  {keys:["giriş","check in","check-in","checkin"],text:"Giriş saati 14:00'ten itibaren. Daha erken gelecekseniz erken giriş imkânını resepsiyonla teyit edin."},
  {keys:["çıkış","check out","checkout"],text:"Çıkış saati 11:00'e kadardır."},
  {keys:["wifi","wi-fi","internet"],text:"Misafirler için ücretsiz Wi-Fi mevcuttur."},
  {keys:["kahvaltı","yemek","sabah"],text:"Kontinental kahvaltı sunulmaktadır. Seçtiğiniz fiyata dahil olup olmadığını resepsiyonla teyit edin."},
  {keys:["havalimanı","transfer","servis","taksi"],text:"Ek ücret karşılığında havalimanı transferi sunulabilir. Düzenlemeleri ve fiyatı resepsiyonla teyit edin."},
  {keys:["adres","konum","nerede","yol tarifi"],text:"Sometimes Hotel, Katip Mustafa Çelebi Mahallesi, Anadolu Sokak No: 6, Beyoğlu, İstanbul, Türkiye adresindedir."},
  {keys:["telefon","ara","iletişim","numara"],text:"Resepsiyona +90 212 292 08 08 numarasından ulaşabilirsiniz."},
  {keys:["resepsiyon","24 saat"],text:"Resepsiyon 24 saat hizmet vermektedir."},
  {keys:["oda","odalar","superior","twin","double"],text:"Yayınlanan oda kategorileri Superior Double, Superior Twin ve Economy Double'dır. Detaylar ve güncel müsaitlik için resepsiyonla görüşün."},
  {keys:["fiyat","ücret","müsait","rezervasyon","ayır","book"],text:"Canlı fiyat veya müsaitlik kontrolü yapamıyorum. Lütfen +90 212 292 08 08 numarasından arayın veya formu kullanarak talep oluşturun."}
 ]
};
const pics = {
 hero:"https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1500&q=85",
 room1:"https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=900&q=80",
 room2:"https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=900&q=80",
 room3:"https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=900&q=80",
 neighbourhood:"https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=1200&q=85"
};
export default function HomePage(){
 const [lang,setLang]=useState<Lang>("EN");
 const [chatOpen,setChatOpen]=useState(false);
 const [messages,setMessages]=useState<Message[]>([{from:"bot",text:copy.EN.chatWelcome}]);
 const [draft,setDraft]=useState("");
 const [copied,setCopied]=useState(false);
 const [aiConfigured,setAiConfigured]=useState(false);
 const [aiStatusChecked,setAiStatusChecked]=useState(false);
 const [chatLoading,setChatLoading]=useState(false);
 const t=copy[lang];
 useEffect(()=>{
  let active=true;
  fetch("/api/concierge",{method:"GET",cache:"no-store"})
   .then(r=>r.json())
   .then(data=>{if(active)setAiConfigured(Boolean(data.configured));})
   .catch(()=>{})
   .finally(()=>{if(active)setAiStatusChecked(true);});
  return ()=>{active=false;};
 },[]);
 const ask=async(raw:string)=>{
  const q=raw.trim();
  if(!q||chatLoading)return;
  setMessages(m=>[...m,{from:"user",text:q}]);
  setDraft("");
  setChatLoading(true);
  try{
   if(!aiConfigured){
    const reply=answers[lang].find(a=>a.keys.some(k=>q.toLowerCase().includes(k)))?.text??t.unknown;
    setMessages(m=>[...m,{from:"bot",text:reply}]);
    return;
   }
   const response=await fetch("/api/concierge",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({
     message:q,
     language:lang,
     history:messages.slice(-8).map(m=>({role:m.from==="user"?"user":"model",text:m.text}))
    })
   });
   const data=await response.json();
   if(!response.ok||!data.reply)throw new Error(data.error||"The assistant is temporarily unavailable.");
   setMessages(m=>[...m,{from:"bot",text:data.reply}]);
  }catch(error){
   const message=error instanceof Error?error.message:"The assistant could not connect. Please try again.";
   setMessages(m=>[...m,{from:"bot",text:message}]);
  }finally{
   setChatLoading(false);
  }
 };
 const sendForm=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const fd=new FormData(e.currentTarget);const summary=["Sometimes Hotel — Stay enquiry",`Name: ${fd.get("name")}`,`Email: ${fd.get("email")}`,`Phone: ${fd.get("phone")||"Not provided"}`,`Check-in: ${fd.get("checkin")}`,`Check-out: ${fd.get("checkout")}`,`Guests: ${fd.get("guests")}`,`Room: ${fd.get("room")}`,`Message: ${fd.get("message")||"—"}`].join("\n");void navigator.clipboard?.writeText(summary);setCopied(true);};
 return <main>
  <div className="wrap"><header className="nav"><a href="#" className="brand">sometimes<small>HOTEL · ISTANBUL</small></a><nav className="navlinks">{t.nav.map((n,i)=><a key={n} href={["#stay","#rooms","#neighbourhood","#contact"][i]}>{n}</a>)}</nav><div className="navright"><button className="lang" onClick={()=>setLang(lang==="EN"?"TR":"EN")}>{lang==="EN"?"TR":"EN"}</button><a className="navcta" href="#contact">{t.book}</a></div></header>
  <section className="hero" id="stay"><div><div className="eyebrow">{t.eyebrow}</div><h1 className="serif">{t.title}</h1><p>{t.intro}</p><div className="heroactions"><a className="btn" href="#rooms">{t.explore}</a><a className="btn ghost" href="#contact">{t.location}</a></div><div className="trustline">{t.proof.map(x=><span key={x}>{x}</span>)}</div></div><div className="heroimage"><img src={pics.hero} alt="Illustrative hotel room photograph; not a verified photo of Sometimes Hotel"/><div className="hero-caption serif">A stay with a sense of place.<small style={{display:"block",font:"10px Arial",letterSpacing:".08em",marginTop:8}}>ILLUSTRATIVE PHOTO · NOT A VERIFIED HOTEL IMAGE</small></div></div></section>
  </div>
  <section className="section"><div className="wrap"><div className="sectionhead"><div><div className="eyebrow">{t.aboutEy}</div><h2>{t.aboutTitle}</h2></div><p>{t.aboutText}</p></div><div className="featuregrid">{t.features.map(([n,h,p])=><article className="feature" key={n}><div className="num">{n}</div><h3>{h}</h3><p>{p}</p></article>)}</div></div></section>
  <section className="section" id="rooms"><div className="wrap"><div className="sectionhead"><div><div className="eyebrow">ROOMS & COMFORT</div><h2>{t.roomsTitle}</h2></div><p>{t.roomsIntro}<br/><strong>Note: room images are illustrative stock photography, not verified photographs of this hotel.</strong></p></div><div className="rooms">{t.roomNames.map((n,i)=><article className="room" key={n}><img src={[pics.room1,pics.room2,pics.room3][i]} alt={"Illustrative stock image for "+n+"; not a verified photo of Sometimes Hotel"}/><div className="roombody"><small>ROOM {String(i+1).padStart(2,"0")}</small><h3>{n}</h3><p>{t.roomDesc}</p><a href="#contact" className="eyebrow">ENQUIRE →</a></div></article>)}</div></div></section>
  <section className="section" id="neighbourhood"><div className="wrap split"><img src={pics.neighbourhood} alt="Illustrative Istanbul neighbourhood photograph"/><div><div className="eyebrow">{t.neighbour}</div><h2>{t.neighbourTitle}</h2><p>{t.neighbourText}</p><p><strong>Katip Mustafa Çelebi Mahallesi, Anadolu Sokak No: 6, Beyoğlu, Istanbul, Türkiye</strong></p><a className="btn ghost" target="_blank" rel="noreferrer" href="https://www.google.com/maps/search/?api=1&query=Sometimes+Hotel+Anadolu+Sokak+No+6+Beyoglu+Istanbul">{lang==="EN"?"Open directions":"Yol tarifi al"}</a></div></div></section>
  <section className="section"><div className="wrap"><div className="sectionhead"><div><div className="eyebrow">GOOD TO KNOW</div><h2>{t.faqTitle}</h2></div></div><div className="faqgrid">{t.faqs.map(([q,a])=><article className="faq" key={q}><h3>{q}</h3><p>{a}</p></article>)}</div></div></section>
  <section className="contactband" id="contact"><div className="wrap contactgrid"><div><div className="eyebrow">{t.contactEy}</div><h2 className="serif" style={{fontSize:"clamp(42px,5vw,62px)",fontWeight:400,lineHeight:1.02,margin:"16px 0"}}>{t.contactTitle}</h2><p>{t.contactText}</p><a className="btn" href="tel:+902122920808">+90 212 292 08 08 · {t.call}</a><p className="notice">{t.demo}</p></div><div style={{background:"#f5f3ed",color:"#1d2822",padding:28}}><h3 className="serif" style={{fontSize:28,fontWeight:400,marginTop:0}}>{t.formTitle}</h3><form onSubmit={sendForm} className="formgrid"><div className="field"><label>{t.name}</label><input name="name" required/></div><div className="field"><label>{t.email}</label><input name="email" type="email" required/></div><div className="field"><label>{t.phone}</label><input name="phone" type="tel"/></div><div className="field"><label>{t.guests}</label><select name="guests"><option>1</option><option>2</option><option>3</option><option>4+</option></select></div><div className="field"><label>{t.checkin}</label><input name="checkin" type="date" required/></div><div className="field"><label>{t.checkout}</label><input name="checkout" type="date" required/></div><div className="field full"><label>{t.room}</label><select name="room"><option>Superior Double</option><option>Superior Twin</option><option>Economy Double</option><option>No preference</option></select></div><div className="field full"><label>{t.message}</label><textarea name="message"/></div><div className="field full"><button className="btn" type="submit">{t.send}</button><p className="formnote">{t.formHint}</p>{copied&&<p role="status" className="formnote">{t.copied}</p>}</div></form></div></div></section>
  <footer className="wrap footer"><span>© {new Date().getFullYear()} SOMETIMES HOTEL · ISTANBUL</span><span>{t.footer}</span><span><a href="tel:+902122920808">+90 212 292 08 08</a></span></footer>
  {chatOpen&&<div className="chatpanel" role="dialog" aria-label={t.chatTitle}><div className="chathead"><div><strong>{t.chatTitle}</strong><small>{t.chatSub} · {aiConfigured?"Live AI · Gemini":aiStatusChecked?"Guided demo mode · add a Gemini key for live AI":"Checking assistant…"}</small></div><button onClick={()=>setChatOpen(false)} style={{background:"transparent",border:0,color:"white",fontSize:20,cursor:"pointer"}} aria-label={t.close}>×</button></div><div className="chatbody">{messages.map((m,i)=><div key={i} className={"bubble "+(m.from==="user"?"user":"")}>{m.text}</div>)}{chatLoading&&<div className="bubble" aria-live="polite">{lang==="EN"?"Thinking…":"Yanıt hazırlanıyor…"}</div>}<div className="quick">{(lang==="EN"?["Check-in time","Breakfast","Airport transfer","Where are you?"]:["Giriş saati","Kahvaltı","Havalimanı transferi","Neredesiniz?"]).map(q=><button key={q} onClick={()=>ask(q)}>{q}</button>)}</div></div><form className="chatinput" onSubmit={e=>{e.preventDefault();void ask(draft);}}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder={t.placeholder} disabled={chatLoading}/><button disabled={chatLoading||!draft.trim()}>{chatLoading?(lang==="EN"?"…":"…"):t.sendChat}</button></form></div>}
  <button className="chatbubble" onClick={()=>setChatOpen(o=>!o)}>{chatOpen?t.close:t.chat} ✦</button>
 </main>;
}
