"use client";

import Image from "next/image";
import { useRef, useState } from "react";

const poster = "/images/coffee-roasting-poster.jpg";

export default function Hero() {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const showFallback = (error: unknown) => {
    console.error("Hero video unavailable; displaying the local poster:", error);
    setFailed(true);
    setReady(false);
  };

  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-media" aria-hidden="true">
      <Image className="hero-poster" src={poster} alt="" fill priority sizes="100vw" />
      {!failed && <video
        ref={video}
        className={`hero-video${ready ? " is-ready" : ""}`}
        autoPlay muted loop playsInline
        controls={false}
        disablePictureInPicture
        disableRemotePlayback
        src="/videos/coffee-roasting.mp4"
        poster={poster}
        preload="metadata"
        tabIndex={-1}
        onPlaying={() => setReady(true)}
        onCanPlay={() => {
          if (!ready) void video.current?.play().catch(showFallback);
        }}
        onError={() => showFallback(video.current?.error?.message || "Video could not be loaded")}
      />}
    </div>
    <div className="hero-scrim" aria-hidden="true" />
    <div className="container hero-content">
      <div className="hero-topline">
        <span>THE DAILY RITUAL</span>
      </div>
      <div className="hero-main">
        <div className="hero-copy">
          <span className="eyebrow"><span className="eyebrow-line" /> FROM THE HIGHLANDS, WITH CARE</span>
          <h1 id="hero-title">High-grown coffee from the <em>East African highlands.</em></h1>
          <p>Roasted in Portland, Oregon. Thoughtfully sourced, freshly roasted, and made for the moments worth slowing down for.</p>
          <div className="hero-actions">
            <a className="button button-dark" href="#coffees">Shop the coffees <span>↗</span></a>
            <a className="button button-outline" href="#subscriptions">Start a subscription <span>↗</span></a>
          </div>
          <div className="stats">
            <div><strong>2</strong><span>ORIGINS<br />Kenya & Ethiopia</span></div>
            <div><strong>10%</strong><span>OFF EVERY<br />subscription bag</span></div>
            <div><strong>48h</strong><span>ROAST-TO-SHIP<br />window</span></div>
          </div>
        </div>
        <a className="roast-note" href="#coffees" aria-label="Shop this week's roast: Kenya AA Nyeri">
          <span>THIS WEEK&apos;S ROAST</span>
          <strong>Kenya AA Nyeri</strong>
          <em>Blackcurrant, Hibiscus</em>
          <span className="roast-note-arrow" aria-hidden="true">↗</span>
        </a>
      </div>
      <a className="hero-credit" href="https://www.pexels.com/video/coffee-beans-in-roasting-machine-6280333/" target="_blank" rel="noreferrer">Roasting footage: Olha Ruskykh / Pexels ↗</a>
    </div>
  </section>;
}
