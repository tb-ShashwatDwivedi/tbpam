// Performance optimization utilities

// Debounce function for search inputs and API calls
export function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// Throttle function for scroll events and resize
export function throttle(func, limit) {
  let inThrottle;
  return function executedFunction(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

// Preload critical pages for faster navigation
export function preloadRoute(routeImport) {
  // Only preload if the user is likely to navigate (on hover or focus)
  const timer = setTimeout(() => {
    routeImport().catch(() => {
      // Silently fail - user might not navigate there
    });
  }, 100);
  
  return () => clearTimeout(timer);
}

// Intersection Observer for lazy loading components
export function createIntersectionObserver(callback, options = {}) {
  const defaultOptions = {
    rootMargin: '50px',
    threshold: 0.1,
    ...options
  };

  if (!window.IntersectionObserver) {
    // Fallback for older browsers
    callback({ isIntersecting: true });
    return { disconnect: () => {} };
  }

  return new IntersectionObserver((entries) => {
    entries.forEach(entry => callback(entry));
  }, defaultOptions);
}

// Memory management for large data sets
export function createVirtualList(items, itemHeight, containerHeight) {
  const visibleCount = Math.ceil(containerHeight / itemHeight);
  const startIndex = Math.max(0, Math.floor(window.scrollY / itemHeight) - 5);
  const endIndex = Math.min(items.length, startIndex + visibleCount + 10);
  
  return {
    visibleItems: items.slice(startIndex, endIndex),
    startIndex,
    endIndex,
    totalHeight: items.length * itemHeight,
    offsetY: startIndex * itemHeight
  };
}

// Cache management for API responses
class CacheManager {
  constructor(maxSize = 100, ttl = 5 * 60 * 1000) { // 5 minutes default TTL
    this.cache = new Map();
    this.maxSize = maxSize;
    this.ttl = ttl;
  }

  set(key, value) {
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    
    this.cache.set(key, {
      value,
      timestamp: Date.now()
    });
  }

  get(key) {
    const item = this.cache.get(key);
    if (!item) return null;
    
    if (Date.now() - item.timestamp > this.ttl) {
      this.cache.delete(key);
      return null;
    }
    
    return item.value;
  }

  clear() {
    this.cache.clear();
  }

  has(key) {
    const item = this.cache.get(key);
    if (!item) return false;
    
    if (Date.now() - item.timestamp > this.ttl) {
      this.cache.delete(key);
      return false;
    }
    
    return true;
  }
}

export const apiCache = new CacheManager();

// // Performance monitoring
// export function measurePerformance(name, fn) {
//   return async (...args) => {
//     const startTime = performance.now();
//     try {
//       const result = await fn(...args);
//       const endTime = performance.now();
      
//       if (process.env.NODE_ENV === 'development') {
//         console.log(`⚡ ${name} took ${(endTime - startTime).toFixed(2)}ms`);
//       }
      
//       return result;
//     } catch (error) {
//       const endTime = performance.now();
//       if (process.env.NODE_ENV === 'development') {
//         console.error(`❌ ${name} failed after ${(endTime - startTime).toFixed(2)}ms`, error);
//       }
//       throw error;
//     }
//   };
// }

// Smooth scroll utility
export function smoothScrollTo(element, to, duration = 300) {
  const start = element.scrollTop;
  const change = to - start;
  const startTime = performance.now();

  function animateScroll(currentTime) {
    const timeElapsed = currentTime - startTime;
    const progress = Math.min(timeElapsed / duration, 1);
    
    // Easing function for smooth animation
    const ease = progress < 0.5
      ? 2 * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 2) / 2;
    
    element.scrollTop = start + change * ease;
    
    if (progress < 1) {
      requestAnimationFrame(animateScroll);
    }
  }

  requestAnimationFrame(animateScroll);
}

// Prefetch images and assets
export function prefetchImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Bundle size optimization helpers
export function importWithRetry(importFn, retries = 3) {
  return new Promise((resolve, reject) => {
    importFn()
      .then(resolve)
      .catch((error) => {
        if (retries > 0) {
          setTimeout(() => {
            importWithRetry(importFn, retries - 1)
              .then(resolve)
              .catch(reject);
          }, 1000);
        } else {
          reject(error);
        }
      });
  });
}

// React performance helpers
export function fastMemo(Component) {
  return React.memo(Component, (prevProps, nextProps) => {
    // Shallow comparison for most cases
    const prevKeys = Object.keys(prevProps);
    const nextKeys = Object.keys(nextProps);
    
    if (prevKeys.length !== nextKeys.length) return false;
    
    for (const key of prevKeys) {
      if (prevProps[key] !== nextProps[key]) return false;
    }
    
    return true;
  });
} 