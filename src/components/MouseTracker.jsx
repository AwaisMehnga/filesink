import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

export default function MouseTracker() {
  const dotRef = useRef(null);
  const reticleRef = useRef(null);
  const coordsRef = useRef(null);
  const [label, setLabel] = useState('');
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia('(pointer: fine)').matches) {
      return undefined;
    }

    const dot = dotRef.current;
    const reticle = reticleRef.current;
    const coords = coordsRef.current;
    if (!dot || !reticle || !coords) return undefined;

    gsap.set([dot, reticle, coords], { autoAlpha: 0 });

    const dotX = gsap.quickTo(dot, 'x', { duration: 0.1, ease: 'power3.out' });
    const dotY = gsap.quickTo(dot, 'y', { duration: 0.1, ease: 'power3.out' });
    const retX = gsap.quickTo(reticle, 'x', { duration: 0.3, ease: 'power3.out' });
    const retY = gsap.quickTo(reticle, 'y', { duration: 0.3, ease: 'power3.out' });
    const coordX = gsap.quickTo(coords, 'x', { duration: 0.25, ease: 'power3.out' });
    const coordY = gsap.quickTo(coords, 'y', { duration: 0.25, ease: 'power3.out' });

    let visible = false;

    const onMove = (e) => {
      const { clientX, clientY } = e;
      if (!visible) {
        visible = true;
        gsap.to([dot, reticle, coords], { autoAlpha: 1, duration: 0.25 });
      }

      dotX(clientX - 4);
      dotY(clientY - 4);
      retX(clientX - 18);
      retY(clientY - 18);
      coordX(clientX + 22);
      coordY(clientY + 18);

      coords.textContent = `X:${String(Math.round(clientX)).padStart(4, '0')} Y:${String(
        Math.round(clientY),
      ).padStart(4, '0')}`;

      const target = e.target?.closest?.('a, button, [role="button"], [data-cursor]');
      if (target) {
        setIsActive(true);
        setLabel(target.getAttribute('data-cursor') || '');
      } else {
        setIsActive(false);
        setLabel('');
      }
    };

    const onDown = () => {
      gsap.to(reticle, { scale: 0.78, duration: 0.12, ease: 'power2.out' });
    };

    const onUp = () => {
      gsap.to(reticle, { scale: 1, duration: 0.2, ease: 'power2.out' });
    };

    const onLeave = () => {
      visible = false;
      gsap.to([dot, reticle, coords], { autoAlpha: 0, duration: 0.2 });
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);
    document.addEventListener('mouseleave', onLeave);

    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  useEffect(() => {
    if (!reticleRef.current) return;
    gsap.to(reticleRef.current, {
      scale: isActive ? 1.55 : 1,
      duration: 0.25,
      ease: 'power3.out',
    });
  }, [isActive]);

  // No isolated parent stacking context so mix-blend-difference blends directly against page bg
  return (
    <>
      <div
        ref={dotRef}
        className="pointer-events-none fixed left-0 top-0 z-[9999] hidden h-2 w-2 bg-white mix-blend-difference lg:block"
      />

      <div
        ref={reticleRef}
        className="pointer-events-none fixed left-0 top-0 z-[9999] hidden h-9 w-9 place-items-center border border-white mix-blend-difference lg:grid"
      >
        {label && (
          <span className="font-mono-code text-[7px] font-bold uppercase tracking-[0.12em] text-white">
            {label}
          </span>
        )}
      </div>

      <div
        ref={coordsRef}
        className="font-mono-code pointer-events-none fixed left-0 top-0 z-[9999] hidden border border-black bg-white px-1.5 py-0.5 text-[9px] font-bold tracking-[0.12em] text-black lg:block"
      >
        X:0000 Y:0000
      </div>
    </>
  );
}
