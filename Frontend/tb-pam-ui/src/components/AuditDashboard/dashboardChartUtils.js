import { useEffect, useState } from "react";

/** Easing for count-up animation */
export const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * Animated count hook — returns interpolated integer while animating.
 */
export const useCountUp = (target, { duration = 900, enabled = true } = {}) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setDisplay(target);
      return undefined;
    }

    const safeTarget = Number(target) || 0;
    if (safeTarget === 0) {
      setDisplay(0);
      return undefined;
    }

    let frame = 0;
    let start = null;

    const tick = (timestamp) => {
      if (!start) start = timestamp;
      const elapsed = timestamp - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = easeOutCubic(progress);
      setDisplay(Math.round(safeTarget * eased));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, enabled]);

  return display;
};

/** Build sparkline heights (0–1) from optional trend direction */
export const buildSparklinePoints = (trend, points = 7, seed = 0) => {
  const direction = trend == null ? 0 : trend > 0 ? 1 : trend < 0 ? -1 : 0;

  return Array.from({ length: points }, (_, i) => {
    const t = points <= 1 ? 0 : i / (points - 1);
    const base = 0.25 + (direction >= 0 ? t * 0.55 : (1 - t) * 0.55);
    const wave = Math.sin(i * 1.35 + seed) * 0.07;
    return Math.min(1, Math.max(0.12, base + wave));
  });
};

export const formatCount = (n) => {
  const num = Number(n) || 0;
  return num.toLocaleString();
};

export const getSessionActivityRisk = (count) => {
  if (count >= 8) return { label: "High", tone: "danger" };
  if (count >= 3) return { label: "Medium", tone: "warning" };
  return { label: "Low", tone: "success" };
};
