import { useLayoutEffect, useRef, useState } from 'react';

/** Größe eines Elements in Pixeln, damit SVGs ihre Fläche füllen und Beschriftungen lesbar bleiben. */
export function useSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () =>
      setSize((old) => {
        const [width, height] = [element.clientWidth, element.clientHeight];
        return old.width === width && old.height === height ? old : { width, height };
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}
