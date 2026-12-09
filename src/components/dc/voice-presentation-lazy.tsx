"use client";

import { useEffect, useRef, useState } from "react";
import VoicePresentation from "./voice-presentation";

/**
 * Monta la presentación por voz recién cuando el usuario se acerca a la
 * sección. Así el polling a /voz/api/presentation no arranca al cargar la
 * home: solo cuando la demo baja hasta el bloque de voz.
 */
export default function LazyVoicePresentation() {
  const ref = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (shouldLoad) {
    return <VoicePresentation />;
  }

  return (
    <div id="voz-en-vivo" ref={ref} className="mx-auto w-full max-w-7xl px-6 py-32 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-400 dark:text-zinc-600">
        Presentación por voz
      </p>
    </div>
  );
}
