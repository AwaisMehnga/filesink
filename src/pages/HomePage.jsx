import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  ArrowUpRight,
  Heart,
  Laptop,
  Smartphone,
  Tablet,
  Wifi,
} from 'lucide-react';

const SinkParticleSection = lazy(() => import('../components/SinkParticleSection'));

gsap.registerPlugin(ScrollTrigger);

const LINKEDIN_URL = 'https://www.linkedin.com/in/awaismehnga/';
const GITHUB_REPO_URL = 'https://github.com/awaismehnga/filesink';

const HERO_DECK = [
  {
    index: '01',
    title: 'SAME WIFI & HOTSPOT',
    tag: 'DIRECT',
    image: '/visuals/wifi-pipe.jpg',
    caption: 'WORKS ON WIFI OR HOTSPOT',
    toast: 'photo_raw.png received in original quality',
  },
  {
    index: '02',
    title: 'QR & 6-CHAR PAIRING',
    tag: '3 SEC PAIR',
    image: '/visuals/qr-pair.jpg',
    caption: 'SCAN OR ENTER 6-CHAR CODE',
    toast: 'Paired with MacBook on local network',
  },
  {
    index: '03',
    title: 'ORIGINAL QUALITY',
    tag: 'NO COMPRESSION',
    image: '/visuals/full-quality.jpg',
    caption: 'KEEP FULL RESOLUTION FILES',
    toast: '3 files ready to save (no compression)',
  },
  {
    index: '04',
    title: 'PRIVATE & ENCRYPTED',
    tag: 'OPEN SOURCE',
    image: '/visuals/encrypted-drain.jpg',
    caption: 'NOTHING SAVED ONLINE',
    toast: 'Private encrypted transfer complete',
  },
];

const SINK_SPECS = [
  {
    index: '01',
    title: 'CHAT APPS RUIN QUALITY',
    tag: 'COMPRESSED',
    image: '/visuals/full-quality.jpg',
    caption: 'KEEP ORIGINAL PHOTO & VIDEO QUALITY',
  },
  {
    index: '02',
    title: 'CABLES & WRONG ADAPTERS',
    tag: 'CLUTTERED',
    image: '/visuals/problem-cables.jpg',
    caption: 'NO USB DRIVES OR CORDS NEEDED',
  },
  {
    index: '03',
    title: 'SLOW UPLOADS & SIZE CAPS',
    tag: '25 MB LIMITS',
    image: '/visuals/wifi-pipe.jpg',
    caption: 'MOVE FILES RIGHT ACROSS YOUR DESK',
  },
  {
    index: '04',
    title: 'FORCED LOGINS & STORAGE',
    tag: 'TRACKED',
    image: '/visuals/encrypted-drain.jpg',
    caption: 'NO ACCOUNTS • NOTHING STORED ONLINE',
  },
];

const FLOW_CARDS = [
  {
    num: '01',
    title: 'JOIN WIFI OR HOTSPOT',
    line: 'Connect both devices to the same Wi-Fi network or mobile hotspot.',
    image: '/visuals/wifi-pipe.jpg',
    badge: 'CONNECT',
  },
  {
    num: '02',
    title: 'SCAN OR ENTER CODE',
    line: 'Open filesink on both devices and pair with the QR or 6-character code.',
    image: '/visuals/qr-pair.jpg',
    badge: 'PAIR',
  },
  {
    num: '03',
    title: 'SEND ORIGINAL FILES',
    line: 'Drop full-quality photos, documents, or links and save them right away.',
    image: '/visuals/full-quality.jpg',
    badge: 'SHARE',
  },
];

const METRICS = [
  { value: 0, suffix: '', label: 'ACCOUNTS NEEDED' },
  { value: 3, suffix: ' MIN', label: 'ROOM EXPIRY' },
  { value: 2, suffix: '', label: 'WAYS TO PAIR' },
  { value: 100, suffix: '%', label: 'OPEN SOURCE' },
];

function MagneticBoxButton({ to, children, inverted = false, className = '' }) {
  const btnRef = useRef(null);
  const fillRef = useRef(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const el = btnRef.current;
    if (!el) return undefined;

    if (fillRef.current) {
      gsap.set(fillRef.current, { yPercent: 102 });
    }

    const xTo = gsap.quickTo(el, 'x', { duration: 0.35, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.35, ease: 'power3.out' });

    const onMove = (e) => {
      const rect = el.getBoundingClientRect();
      xTo((e.clientX - rect.left - rect.width / 2) * 0.24);
      yTo((e.clientY - rect.top - rect.height / 2) * 0.24);
    };

    const onEnter = () => {
      setHovered(true);
      if (fillRef.current) {
        gsap.killTweensOf(fillRef.current);
        gsap.to(fillRef.current, { yPercent: 0, duration: 0.3, ease: 'power3.out' });
      }
    };

    const onLeave = () => {
      setHovered(false);
      gsap.to(el, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1, 0.45)' });
      if (fillRef.current) {
        gsap.killTweensOf(fillRef.current);
        gsap.to(fillRef.current, { yPercent: 102, duration: 0.25, ease: 'power2.in' });
      }
    };

    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseenter', onEnter);
    el.addEventListener('mouseleave', onLeave);

    return () => {
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseenter', onEnter);
      el.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  const baseStyle = inverted
    ? `border-white bg-white ${hovered ? 'text-white' : 'text-black'}`
    : `border-black bg-black box-shadow-hard-sm ${hovered ? 'text-black' : 'text-white'}`;

  const fillStyle = inverted ? 'bg-black' : 'bg-white';

  return (
    <Link
      ref={btnRef}
      to={to}
      className={`relative inline-flex items-center justify-center gap-3 overflow-hidden border px-6 py-4 text-xs font-bold uppercase tracking-[0.2em] transition-colors duration-200 ${baseStyle} ${className}`}
    >
      <span ref={fillRef} className={`pointer-events-none absolute inset-0 z-0 ${fillStyle}`} />
      <span className="relative z-10 inline-flex items-center gap-3">{children}</span>
    </Link>
  );
}

function HeroSection() {
  const deckRef = useRef(null);
  const toastRef = useRef(null);
  const cardRefs = useRef([]);
  const isAnimatingRef = useRef(false);
  const isHoveredRef = useRef(false);
  const [order, setOrder] = useState([0, 1, 2, 3]);

  const layoutCards = useCallback((currentOrder, animate = true) => {
    currentOrder.forEach((itemIdx, stackPos) => {
      const el = cardRefs.current[itemIdx];
      if (!el) return;

      const props = {
        x: stackPos * 10,
        y: stackPos * 9,
        rotation: stackPos === 0 ? 0 : stackPos % 2 === 1 ? 1.6 : -1.4,
        scale: 1 - stackPos * 0.035,
        zIndex: 40 - stackPos * 10,
        opacity: 1 - stackPos * 0.16,
      };

      if (animate) {
        gsap.to(el, {
          ...props,
          duration: 0.52,
          ease: 'power3.out',
        });
      } else {
        gsap.set(el, props);
      }
    });
  }, []);

  const cycleCard = useCallback(() => {
    if (isAnimatingRef.current) return;
    isAnimatingRef.current = true;

    const topIdx = order[0];
    const topEl = cardRefs.current[topIdx];
    const nextOrder = [...order.slice(1), topIdx];

    if (!topEl) {
      setOrder(nextOrder);
      isAnimatingRef.current = false;
      return;
    }

    if (toastRef.current) {
      gsap.fromTo(
        toastRef.current,
        { y: -6, scale: 0.96 },
        { y: 0, scale: 1, duration: 0.35, ease: 'back.out(1.7)' },
      );
    }

    gsap.to(topEl, {
      x: 75,
      y: -14,
      rotation: 6,
      opacity: 0,
      duration: 0.28,
      ease: 'power2.in',
      onComplete: () => {
        setOrder(nextOrder);
        gsap.set(topEl, { x: 30, y: 27, rotation: -1.4, scale: 0.9, zIndex: 10 });
        layoutCards(nextOrder, true);
        setTimeout(() => {
          isAnimatingRef.current = false;
        }, 300);
      },
    });
  }, [order, layoutCards]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      order.forEach((itemIdx, stackPos) => {
        const el = cardRefs.current[itemIdx];
        if (!el) return;
        gsap.fromTo(
          el,
          { x: 32, y: 48, opacity: 0, scale: 0.92, rotation: 3 },
          {
            x: stackPos * 10,
            y: stackPos * 9,
            rotation: stackPos === 0 ? 0 : stackPos % 2 === 1 ? 1.6 : -1.4,
            scale: 1 - stackPos * 0.035,
            zIndex: 40 - stackPos * 10,
            opacity: 1 - stackPos * 0.16,
            duration: 0.75,
            delay: 0.15 + stackPos * 0.07,
            ease: 'power4.out',
          },
        );
      });

      if (toastRef.current) {
        gsap.fromTo(
          toastRef.current,
          { y: 18, opacity: 0, scale: 0.92 },
          { y: 0, opacity: 1, scale: 1, duration: 0.65, delay: 0.45, ease: 'back.out(1.5)' },
        );
      }
    }, deckRef);

    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!isHoveredRef.current) {
        cycleCard();
      }
    }, 4500);
    return () => clearInterval(interval);
  }, [cycleCard]);

  const handleMouseMove = (e) => {
    if (!deckRef.current || isAnimatingRef.current) return;
    const rect = deckRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;

    order.forEach((itemIdx, stackPos) => {
      const el = cardRefs.current[itemIdx];
      if (!el) return;
      const depth = (4 - stackPos) * 4.5;
      gsap.to(el, {
        x: stackPos * 10 + nx * depth,
        y: stackPos * 9 + ny * depth,
        duration: 0.4,
        ease: 'power2.out',
        overwrite: 'auto',
      });
    });
  };

  const handleMouseLeave = () => {
    isHoveredRef.current = false;
    if (!isAnimatingRef.current) {
      layoutCards(order, true);
    }
  };

  const activeItem = HERO_DECK[order[0]];

  return (
    <section className="fs-hero border-b border-black">
      {/* Plane 0: Center Visual Stage (feathered bottom edge behind giant headline) */}
      <div className="fs-hero-stage">
        <div
          ref={deckRef}
          onMouseEnter={() => {
            isHoveredRef.current = true;
          }}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onClick={cycleCard}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              cycleCard();
            }
          }}
          aria-label="Cycle preview frames"
          className="fs-hero-stage-mask cursor-pointer select-none pr-7 pb-7"
        >
          {HERO_DECK.map((item, idx) => (
            <div
              key={item.index}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              className="absolute inset-0 mr-7 mb-7 overflow-hidden border-2 border-black bg-white box-shadow-hard"
            >
              <img
                src={item.image}
                alt={item.title}
                className="h-full w-full object-cover grayscale contrast-110"
              />
              <div className="absolute left-3 top-3 border border-black bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-black">
                /{item.index}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Plane 1: Giant 2-Line Staggered Poster Headline */}
      <h1 className="fs-hero-headline font-display font-bold uppercase tracking-[-0.055em] text-black">
        <span className="block overflow-hidden pb-1">
          <span className="hero-line-inner block">FAST, PRIVATE</span>
        </span>
        <span className="mt-1 flex justify-end overflow-hidden pb-1">
          <span className="hero-line-inner inline-flex items-baseline gap-3">
            <span>FILE</span>
            <span className="bg-black px-3 py-0.5 text-white">SHARING.</span>
          </span>
        </span>
      </h1>

      {/* Plane 2: Floating 3D-Tilted Boxy Transfer Notification Card */}
      <button
        ref={toastRef}
        type="button"
        onClick={cycleCard}
        aria-label="Next preview notification"
        className="fs-hero-toast flex cursor-pointer items-center gap-2.5 border-2 border-black bg-white px-3 py-2 text-left box-shadow-hard-sm transition-transform hover:scale-[1.02]"
      >
        <img src="/logo.svg" alt="" className="h-7 w-7 shrink-0 border border-black" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 text-[9px] font-bold uppercase tracking-[0.16em]">
            <span className="text-black">filesink</span>
            <span className="text-zinc-400">now</span>
          </div>
          <p className="mt-0.5 truncate text-[11px] font-medium leading-tight text-zinc-700">
            {activeItem.toast}
          </p>
        </div>
        <img
          src={activeItem.image}
          alt=""
          className="h-8 w-8 shrink-0 border border-black object-cover grayscale"
        />
      </button>

      {/* Plane 3a: Proof Stat & Device Cluster (Desktop top-left / Tablet top-right / Mobile bottom) */}
      <div className="fs-hero-proof hero-sub">
        <TrustStatBlock />
      </div>

      {/* Plane 3b: Editorial Copy + Responsive CTAs + Secondary GitHub Link */}
      <div className="fs-hero-side hero-sub">
        <p className="text-sm leading-6 font-medium text-zinc-800 sm:text-base sm:leading-7">
          Share photos, documents, and links between your devices on the same Wi-Fi or mobile
          hotspot.
        </p>

        <div className="fs-hero-side-actions">
          <MagneticBoxButton to="/share">
            <span>START SHARING</span>
            <ArrowRight size={15} />
          </MagneticBoxButton>

          <a
            href="#how-it-works"
            className="inline-flex items-center justify-between gap-3 border border-black bg-white px-5 py-4 text-xs font-bold uppercase tracking-[0.18em] text-black transition-colors hover:bg-zinc-100"
          >
            <span>HOW IT WORKS</span>
            <span className="border-l border-black/30 pl-3 text-[10px] text-zinc-500">
              3 STEPS
            </span>
          </a>
        </div>

        <p className="mt-3 text-xs text-zinc-500">
          Open source?{' '}
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-black underline underline-offset-4 hover:opacity-70"
          >
            View on GitHub
          </a>
        </p>
      </div>

      {/* Plane 3c: Desktop Bottom-Right Inline CTA Slot (beside Line 1, above Line 2) */}
      <div className="fs-hero-actions hero-sub">
        <MagneticBoxButton to="/share">
          <span>START SHARING</span>
          <ArrowRight size={15} />
        </MagneticBoxButton>

        <a
          href="#how-it-works"
          className="inline-flex items-center gap-3 border border-black bg-white px-5 py-4 text-xs font-bold uppercase tracking-[0.18em] text-black transition-colors hover:bg-zinc-100"
        >
          <span>HOW IT WORKS</span>
          <span className="border-l border-black/30 pl-3 text-[10px] text-zinc-500">
            3 STEPS
          </span>
        </a>
      </div>
    </section>
  );
}

function TrustStatBlock() {
  return (
    <div className="flex flex-col items-start">
      <div className="flex items-center gap-3">
        <span className="font-display text-4xl font-bold tracking-[-0.04em] text-black xl:text-5xl">
          100%
        </span>
        <div className="text-[11px] font-semibold leading-tight text-zinc-600">
          <span className="block text-black">open source</span>
          <span className="block">free forever</span>
        </div>
      </div>

      {/* Boxy device cluster */}
      <div className="mt-3 flex items-center">
        {[
          { Icon: Laptop, label: 'Laptop' },
          { Icon: Smartphone, label: 'Phone' },
          { Icon: Tablet, label: 'Tablet' },
          { Icon: Wifi, label: 'Wi-Fi & Hotspot' },
        ].map(({ Icon, label }, idx) => (
          <span
            key={label}
            title={label}
            className={`grid h-9 w-9 place-items-center border border-black ${
              idx % 2 === 0 ? 'bg-white text-black' : 'bg-black text-white'
            } ${idx > 0 ? '-ml-[1px]' : ''}`}
          >
            <Icon size={15} />
          </span>
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  const pageRef = useRef(null);

  // Marquee ref
  const marqueeTrackRef = useRef(null);
  const marqueeTweenRef = useRef(null);

  // Floating Hover Image Reveal (madewithgsap Tutorial 030 style)
  const listSectionRef = useRef(null);
  const floatingPreviewRef = useRef(null);
  const floatingImgRef = useRef(null);
  const quickXRef = useRef(null);
  const quickYRef = useRef(null);
  const quickRotRef = useRef(null);
  const lastListXRef = useRef(0);
  const [activeSpec, setActiveSpec] = useState(-1);

  // Floating preview mousemove inside spec list
  const handleListMouseMove = (e) => {
    if (!quickXRef.current || !quickYRef.current || !quickRotRef.current) return;
    const vx = e.clientX - lastListXRef.current;
    lastListXRef.current = e.clientX;
    quickXRef.current(e.clientX + 26);
    quickYRef.current(e.clientY - 120);
    quickRotRef.current(gsap.utils.clamp(-7, 7, vx * 0.25));
  };

  const handleSpecEnter = (idx, e, rowEl) => {
    setActiveSpec(idx);

    if (floatingPreviewRef.current && window.matchMedia('(hover: hover)').matches) {
      gsap.to(floatingPreviewRef.current, {
        autoAlpha: 1,
        scale: 1,
        duration: 0.28,
        ease: 'power3.out',
      });
    }
    if (floatingImgRef.current && window.matchMedia('(hover: hover)').matches) {
      gsap.fromTo(
        floatingImgRef.current,
        { scale: 1.15 },
        { scale: 1, duration: 0.45, ease: 'power3.out' },
      );
    }
    void e;
    void rowEl;
  };

  const handleSpecLeave = () => {
    setActiveSpec(-1);
  };

  const handleSpecClick = (idx) => {
    setActiveSpec((prev) => (prev === idx ? -1 : idx));
  };

  const handleListLeave = () => {
    setActiveSpec(-1);
    if (floatingPreviewRef.current) {
      gsap.to(floatingPreviewRef.current, {
        autoAlpha: 0,
        scale: 0.86,
        rotation: 0,
        duration: 0.24,
        ease: 'power2.in',
      });
    }
  };

  useEffect(() => {
    const ctx = gsap.context(() => {
      // QuickTo for floating hover image preview
      if (floatingPreviewRef.current) {
        gsap.set(floatingPreviewRef.current, { autoAlpha: 0, scale: 0.86 });
        quickXRef.current = gsap.quickTo(floatingPreviewRef.current, 'x', {
          duration: 0.35,
          ease: 'power3.out',
        });
        quickYRef.current = gsap.quickTo(floatingPreviewRef.current, 'y', {
          duration: 0.35,
          ease: 'power3.out',
        });
        quickRotRef.current = gsap.quickTo(floatingPreviewRef.current, 'rotation', {
          duration: 0.4,
          ease: 'power3.out',
        });
      }

      // 1. Hero kinetic split-line entrance
      gsap.from('.hero-line-inner', {
        yPercent: 115,
        duration: 0.85,
        stagger: 0.09,
        ease: 'power4.out',
        clearProps: 'transform',
      });

      gsap.from('.hero-sub', {
        y: 16,
        opacity: 0,
        duration: 0.6,
        stagger: 0.07,
        delay: 0.2,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      // 2. Seamless infinite marquee
      if (marqueeTrackRef.current) {
        marqueeTweenRef.current = gsap.to(marqueeTrackRef.current, {
          xPercent: -50,
          duration: 20,
          repeat: -1,
          ease: 'none',
        });
      }

      // 3. Scrubbed Image Clip-Path + Counter-Scale Parallax Trio
      gsap.utils.toArray('.flow-image-mask').forEach((mask, i) => {
        const img = mask.querySelector('img');
        gsap.fromTo(
          mask,
          { clipPath: 'inset(100% 0% 0% 0%)' },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            duration: 0.85,
            delay: i * 0.1,
            ease: 'power4.out',
            scrollTrigger: {
              trigger: '.flow-section',
              start: 'top 78%',
              once: true,
            },
          },
        );

        if (img) {
          gsap.fromTo(
            img,
            { scale: 1.24, yPercent: -6 },
            {
              scale: 1.04,
              yPercent: 6,
              ease: 'none',
              scrollTrigger: {
                trigger: mask,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.5,
              },
            },
          );
        }
      });

      // 4. Scrubbed progress line in Flow section
      gsap.fromTo(
        '.flow-rail-fill',
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: '.flow-section',
            start: 'top 78%',
            end: 'bottom 65%',
            scrub: 0.4,
          },
        },
      );

      // 5. Blueprint cards reveal
      gsap.from('.pipe-card', {
        y: 28,
        opacity: 0,
        duration: 0.7,
        stagger: 0.14,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '.pipe-section',
          start: 'top 82%',
          once: true,
        },
      });

      // 6. Telemetry count-up
      document.querySelectorAll('.metric-num').forEach((el) => {
        const target = Number(el.dataset.target || 0);
        const suffix = el.dataset.suffix || '';
        const obj = { val: 0 };
        ScrollTrigger.create({
          trigger: el,
          start: 'top 90%',
          once: true,
          onEnter: () => {
            if (target === 0) {
              el.textContent = `0${suffix}`;
              return;
            }
            gsap.to(obj, {
              val: target,
              duration: 1.1,
              ease: 'power3.out',
              onUpdate: () => {
                el.textContent = `${Math.round(obj.val)}${suffix}`;
              },
            });
          },
        });
      });

      ScrollTrigger.refresh();
    }, pageRef);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={pageRef} className="relative flex flex-col">
      {/* FLOATING CURSOR-TRACKED IMAGE PREVIEW (Desktop only) */}
      <div
        ref={floatingPreviewRef}
        className="pointer-events-none fixed left-0 top-0 z-50 hidden w-72 overflow-hidden border-2 border-black bg-white box-shadow-hard lg:block"
      >
        <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-100">
          {activeSpec >= 0 && (
            <img
              ref={floatingImgRef}
              src={SINK_SPECS[activeSpec].image}
              alt={SINK_SPECS[activeSpec].title}
              className="h-full w-full object-cover grayscale contrast-110"
            />
          )}
        </div>
        {activeSpec >= 0 && (
          <div className="flex items-center justify-between border-t border-black bg-black px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white">
            <span>{SINK_SPECS[activeSpec].caption}</span>
            <span>/{SINK_SPECS[activeSpec].index}</span>
          </div>
        )}
      </div>

      {/* SECTION 1: FULL-SCREEN POSTER HERO (Unified DOM, 8x.social/for-brands layout) */}
      <HeroSection />

      {/* SECTION 2: KINETIC INFINITE MARQUEE */}
      <section
        className="overflow-hidden border-b border-black bg-black py-3.5 text-white"
        onMouseEnter={() => {
          if (marqueeTweenRef.current) {
            gsap.to(marqueeTweenRef.current, { timeScale: 0.2, duration: 0.4 });
          }
        }}
        onMouseLeave={() => {
          if (marqueeTweenRef.current) {
            gsap.to(marqueeTweenRef.current, { timeScale: 1, duration: 0.4 });
          }
        }}
      >
        <div ref={marqueeTrackRef} className="flex w-max whitespace-nowrap">
          {[0, 1].map((dup) => (
            <div
              key={dup}
              className="flex items-center gap-8 pr-8 text-xs font-bold uppercase tracking-[0.24em]"
            >
              <span>FILESINK</span>
              <span className="text-zinc-500">•</span>
              <span>SAME WIFI &amp; HOTSPOT</span>
              <span className="text-zinc-500">•</span>
              <span>NOTHING STORED ONLINE</span>
              <span className="text-zinc-500">•</span>
              <span>QR &amp; CODE PAIRING</span>
              <span className="text-zinc-500">•</span>
              <span>PRIVATE &amp; ENCRYPTED</span>
              <span className="text-zinc-500">•</span>
              <span>OPEN SOURCE</span>
              <span className="text-zinc-500">•</span>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 3: FLOATING IMAGE REVEAL LIST (madewithgsap Tutorial 030) */}
      <section
        id="features"
        ref={listSectionRef}
        onMouseMove={handleListMouseMove}
        onMouseLeave={handleListLeave}
        className="border-b border-black px-4 py-16 sm:px-6 sm:py-24"
      >
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-500">
                01 THE PROBLEM
              </p>
              <h2 className="font-display mt-2 text-4xl font-bold uppercase tracking-[-0.05em] text-black sm:text-6xl">
                MOVING ONE FILE SHOULDN&apos;T BE HARD.
              </h2>
            </div>
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-500">
              HOVER ROWS TO INSPECT
            </span>
          </div>

          <div className="border-t border-x border-black box-shadow-hard">
            {SINK_SPECS.map((item, idx) => (
              <SpecRevealRow
                key={item.index}
                item={item}
                isActive={activeSpec === idx}
                onEnter={(e, rowEl) => handleSpecEnter(idx, e, rowEl)}
                onLeave={handleSpecLeave}
                onClick={() => handleSpecClick(idx)}
              />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4: INTERACTIVE PARTICLE SINK FIELD */}
      <Suspense fallback={<div className="h-[520px] border-b border-black bg-[#0a0a0a]" />}>
        <SinkParticleSection />
      </Suspense>

      {/* SECTION 5: SCRUBBED CLIP-PATH + PARALLAX IMAGE TRIO */}
      <section
        id="how-it-works"
        className="flow-section border-b border-black px-4 py-16 sm:px-6 sm:py-24"
      >
        <div className="mx-auto max-w-6xl">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-500">
                03 HOW IT WORKS
              </p>
              <h2 className="font-display mt-2 text-4xl font-bold uppercase tracking-[-0.05em] text-black sm:text-6xl">
                CONNECT. PAIR. SEND.
              </h2>
            </div>
            <span className="border border-black px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em]">
              NO INSTALL
            </span>
          </div>

          {/* Scrubbed ScrollTrigger Rail */}
          <div className="mb-10 h-2 w-full border border-black bg-zinc-100">
            <div className="flow-rail-fill h-full origin-left bg-black" />
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {FLOW_CARDS.map((card) => (
              <div
                key={card.num}
                className="group flex flex-col border border-black bg-white box-shadow-hard-sm"
              >
                {/* Clipped Parallax Image Frame */}
                <div className="flow-image-mask relative aspect-[4/3] w-full overflow-hidden border-b border-black bg-zinc-100">
                  <img
                    src={card.image}
                    alt={card.title}
                    className="h-full w-full object-cover grayscale contrast-110 transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute left-3 top-3 border border-black bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-black">
                    /{card.num}
                  </span>
                  <span className="absolute bottom-0 right-0 translate-y-full border-l border-t border-black bg-black px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white transition-transform duration-300 group-hover:translate-y-0">
                    {card.badge}
                  </span>
                </div>

                {/* Minimal Punchy Copy */}
                <div className="p-5">
                  <h3 className="font-display text-xl font-bold uppercase tracking-[-0.03em] text-black">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-5 text-zinc-600">{card.line}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: OPEN SOURCE PROJECT */}
      <section id="privacy" className="pipe-section border-b border-black px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-500">
                04 OPEN SOURCE
              </p>
              <h2 className="font-display mt-2 text-4xl font-bold uppercase tracking-[-0.05em] text-black sm:text-6xl">
                OPEN SOURCE FOR EVERYONE.
              </h2>
            </div>
            <a
              href="https://github.com/awaismehnga/filesink"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 border border-black bg-black px-5 py-3 text-xs font-bold uppercase tracking-[0.2em] text-white box-shadow-hard-sm transition-colors hover:bg-white hover:text-black"
            >
              <span>VIEW ON GITHUB</span>
              <ArrowUpRight size={15} />
            </a>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="pipe-card border border-black bg-white p-6 sm:p-8">
              <div className="flex items-center justify-between border-b border-zinc-300 pb-3 text-xs font-bold uppercase tracking-[0.2em] text-zinc-500">
                <span>FREE TO USE</span>
                <span>MIT LICENSE</span>
              </div>
              <p className="mt-5 text-sm leading-7 text-zinc-700">
                filesink is free for anyone to use on the same Wi-Fi or mobile hotspot. No
                subscriptions, no ads, and no accounts required.
              </p>
            </div>

            <div className="pipe-card border border-black bg-black p-6 text-white box-shadow-hard sm:p-8">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3 text-xs font-bold uppercase tracking-[0.2em]">
                <span>TRANSPARENT CODE</span>
                <span className="bg-white px-2 py-0.5 text-[10px] text-black">COMMUNITY</span>
              </div>
              <p className="mt-5 text-sm leading-7 text-zinc-300">
                Every line of code is public on GitHub. Inspect how your files are handled, suggest
                improvements, or host your own instance anytime.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: METRICS STRIP */}
      <section className="border-b border-black bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-y divide-black border-x border-black lg:grid-cols-4 lg:divide-y-0">
          {METRICS.map((m) => (
            <div key={m.label} className="p-6 sm:p-8">
              <p
                className="metric-num font-display text-4xl font-bold tracking-[-0.04em] text-black sm:text-5xl"
                data-target={m.value}
                data-suffix={m.suffix}
              >
                0{m.suffix}
              </p>
              <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                {m.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 7: INVERTED CTA */}
      <section className="border-b border-black bg-black px-4 py-16 text-white sm:px-6 sm:py-24">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-400">
              [READY]
            </p>
            <h2 className="font-display mt-3 max-w-2xl text-4xl leading-[0.92] font-bold uppercase tracking-[-0.05em] sm:text-6xl">
              SEND YOUR FIRST FILE.
            </h2>
          </div>
          <MagneticBoxButton to="/share" inverted>
            <span>OPEN /SHARE</span>
            <ArrowRight size={15} />
          </MagneticBoxButton>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-4 py-5 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-600 sm:flex-row sm:px-6">
          <span>FILESINK • OPEN SOURCE FILE SHARING</span>
          <a
            href={LINKEDIN_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-black transition hover:underline"
          >
            <span>MADE WITH</span>
            <Heart size={12} className="fill-red-600 text-red-600" />
            <span>BY AWAISMEHNGA</span>
          </a>
        </div>
      </footer>
    </div>
  );
}

function SpecRevealRow({ item, isActive, onEnter, onLeave, onClick }) {
  const rowRef = useRef(null);
  const curtainRef = useRef(null);
  const entryDirRef = useRef(101);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const curtain = curtainRef.current;
    if (!curtain) return;

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      gsap.set(curtain, { yPercent: isActive ? 0 : 101 });
      return;
    }

    gsap.killTweensOf(curtain);

    if (isActive) {
      gsap.fromTo(
        curtain,
        { yPercent: entryDirRef.current },
        { yPercent: 0, duration: 0.3, ease: 'power3.out' },
      );
    } else {
      gsap.to(curtain, {
        yPercent: entryDirRef.current,
        duration: 0.24,
        ease: 'power2.in',
      });
    }
  }, [isActive]);

  const computeDir = (e) => {
    if (!rowRef.current) return 101;
    const rect = rowRef.current.getBoundingClientRect();
    return e.clientY - rect.top < rect.height / 2 ? -101 : 101;
  };

  return (
    <div
      ref={rowRef}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={(e) => {
        if (!window.matchMedia('(hover: hover)').matches) return;
        entryDirRef.current = computeDir(e);
        onEnter(e, rowRef.current);
      }}
      onMouseLeave={(e) => {
        if (!window.matchMedia('(hover: hover)').matches) return;
        entryDirRef.current = computeDir(e);
        onLeave();
      }}
      className="relative cursor-pointer overflow-hidden border-b border-black bg-white"
    >
      <div
        ref={curtainRef}
        className="pointer-events-none absolute inset-0 z-0 bg-black"
      />
      <div
        className={`relative z-10 flex flex-wrap items-center justify-between gap-4 px-5 py-7 transition-colors duration-200 sm:px-8 ${
          isActive ? 'text-white' : 'text-black'
        }`}
      >
        <div className="flex items-center gap-5 sm:gap-8">
          <span
            className={`font-mono-code text-xs font-bold tracking-[0.2em] ${
              isActive ? 'text-zinc-300' : 'text-zinc-500'
            }`}
          >
            /{item.index}
          </span>
          <h3
            className={`font-display text-2xl font-bold uppercase tracking-[-0.04em] sm:text-4xl ${
              isActive ? 'text-white' : 'text-black'
            }`}
          >
            {item.title}
          </h3>
        </div>

        <div className="flex items-center gap-4">
          <span
            className={`border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.2em] ${
              isActive
                ? 'border-white bg-white text-black'
                : 'border-black/30 bg-white text-zinc-700'
            }`}
          >
            {item.tag}
          </span>
          <ArrowUpRight
            size={20}
            className={`transition-transform duration-200 ${
              isActive ? 'translate-x-1 -translate-y-1 text-white' : 'text-black'
            }`}
          />
        </div>
      </div>

      {/* Inline expandable preview for mobile / touch screens when tapped */}
      {isActive && (
        <div className="relative z-10 border-t border-white/20 bg-black px-5 pb-6 pt-4 lg:hidden">
          <div className="overflow-hidden border border-white/30">
            <img
              src={item.image}
              alt={item.title}
              className="aspect-[16/9] w-full object-cover grayscale contrast-110"
            />
          </div>
          <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-300">
            {item.caption}
          </p>
        </div>
      )}
    </div>
  );
}
