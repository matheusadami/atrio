import { useEffect, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { isEqual, isNil } from 'lodash-es';
import { useMedia } from './useMedia';

const STORAGE_KEY = 'atrio-theme';

const storedChoice = () => {
  const theme = window.localStorage.getItem(STORAGE_KEY);
  return isNil(theme) ? undefined : isEqual(theme, 'dark');
};

/** Segue o sistema até o usuário escolher; o novo tema se abre em círculo a partir do botão. */
export function useTheme() {
  const system = useMedia('(prefers-color-scheme: dark)');
  const [chosen, setChosen] = useState(storedChoice);
  const dark = chosen ?? system;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    if (isNil(chosen)) return;
    window.localStorage.setItem(STORAGE_KEY, chosen ? 'dark' : 'light');
  }, [chosen]);

  const toggle = (event: MouseEvent) => {
    const next = !dark;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (isNil(document.startViewTransition) || still) return setChosen(next);
    const { clientX: x, clientY: y } = event;
    const transition = document.startViewTransition(() => {
      flushSync(() => setChosen(next));
      document.documentElement.classList.toggle('dark', next);
    });
    void transition.ready.then(() => {
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 600, easing: 'cubic-bezier(.16,1,.3,1)', pseudoElement: '::view-transition-new(root)' },
      );
    });
  };

  return { dark, toggle };
}
