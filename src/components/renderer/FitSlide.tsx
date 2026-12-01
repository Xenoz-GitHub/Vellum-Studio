import { useEffect, useRef, useState } from 'react';
import type { DesignTokens, Slide } from '../../core/schema';
import { SlideCanvas } from './SlideCanvas';

interface FitSlideProps {
  slide: Slide;
  tokens: DesignTokens;
  width: number;
  height: number;
  /** Re-run entrance animations when this changes. */
  animationKey?: number;
  animated?: boolean;
  className?: string;
  /** Optional max height in px; the slide shrinks to respect it. */
  maxHeight?: number;
}

/**
 * Renders a slide scaled to fill its container's width (responsive previews).
 */
export function FitSlide({ slide, tokens, width, height, animationKey, animated = false, className, maxHeight }: FitSlideProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [containerW, setContainerW] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setContainerW(el.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  let scale = containerW > 0 ? containerW / width : 0;
  if (maxHeight && scale * height > maxHeight) scale = maxHeight / height;

  return (
    <div ref={ref} className={className} style={{ width: '100%' }}>
      <div style={{ height: scale > 0 ? height * scale : undefined, aspectRatio: scale > 0 ? undefined : `${width}/${height}` }} className="flex justify-center">
        {scale > 0 && (
          <SlideCanvas
            slide={slide}
            tokens={tokens}
            width={width}
            height={height}
            scale={Number(scale.toFixed(4))}
            animated={animated}
            animationKey={animationKey}
          />
        )}
      </div>
    </div>
  );
}
