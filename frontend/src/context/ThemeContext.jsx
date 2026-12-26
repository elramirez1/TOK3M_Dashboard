import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';

const STORAGE_KEY = 'tok3m_qa_theme';
const LOGO_ASSETS = [
  '/Logo_QA.png',
  '/Logo_QA_LIGHT.png',
  '/Logo_BRAIN_LIGHT.png',
  '/Logo_agente.png',
  '/LogoTok3m.png',
  '/icons/tokem_logo_agua.png',
];

const preloadedLogosCache = [];

const ThemeContext = createContext({
  theme: 'dark',
  isLight: false,
  toggleTheme: () => {},
  setTheme: () => {},
});

export const ThemeProvider = ({ children }) => {
  const [theme, setThemeState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const fallbackTimerRef = useRef(null);
  const isTransitioningRef = useRef(false);

  useEffect(() => {
    if (preloadedLogosCache.length > 0) return;
    LOGO_ASSETS.forEach((src) => {
      const img = new Image();
      img.src = src;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
      preloadedLogosCache.push(img);
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignorar si storage no está disponible
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    };
  }, []);

  const setTheme = useCallback((next) => {
    setThemeState(next === 'light' ? 'light' : 'dark');
  }, []);

  const toggleTheme = useCallback((event) => {
    if (isTransitioningRef.current) return;

    const nextTheme = theme === 'light' ? 'dark' : 'light';
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function' && !prefersReducedMotion) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let x = vw - 48;
      let y = 36;

      if (nextTheme === 'dark') {
        x = 0;
        y = vh;
      } else if (event?.currentTarget && typeof event.currentTarget.getBoundingClientRect === 'function') {
        const rect = event.currentTarget.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      } else if (typeof event?.clientX === 'number' && typeof event?.clientY === 'number') {
        x = event.clientX;
        y = event.clientY;
      }

      const endRadius = Math.hypot(
        Math.max(x, vw - x),
        Math.max(y, vh - y)
      );

      const rootEl = document.documentElement;
      isTransitioningRef.current = true;
      rootEl.classList.add('vt-freeze');

      const transition = document.startViewTransition(() => {
        rootEl.setAttribute('data-theme', nextTheme);
        flushSync(() => {
          setThemeState(nextTheme);
        });
      });

      transition.ready
        .then(() => {
          rootEl.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 460,
              easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
              fill: 'forwards',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        })
        .catch(() => {});

      transition.finished
        .finally(() => {
          rootEl.classList.remove('vt-freeze');
          isTransitioningRef.current = false;
        })
        .catch(() => {});
      return;
    }

    if (typeof document !== 'undefined' && !prefersReducedMotion) {
      document.documentElement.classList.add('theme-transitioning');
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = setTimeout(() => {
        document.documentElement.classList.remove('theme-transitioning');
      }, 450);
    }
    setThemeState(nextTheme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, isLight: theme === 'light', toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeContext);
