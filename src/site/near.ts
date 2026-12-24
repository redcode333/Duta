import { useEffect, useState, type RefObject } from "react";

/** True from the moment the element is within half a screen, so its pictures are fetched then. */
export function useNear(of: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const coming = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      setNear(true);
      coming.disconnect();
    }, { rootMargin: "50% 0px" });
    coming.observe(of.current!);
    return () => coming.disconnect();
  }, [of]);
  return near;
}
