import { defineNuxtPlugin } from '#imports';
import { useHaptics } from '~/stores/haptics.ts';
export default defineNuxtPlugin(() => {
  const haptics = useHaptics();
  const click = (event: MouseEvent) => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const control = event.target.closest('button');
    if (!control || control.disabled || control.closest('[inert], .bottom-nav') || control.matches('[role="switch"]')) return;
    haptics.play();
  };
  document.addEventListener('click', click);
  if (import.meta.hot) import.meta.hot.dispose(() => document.removeEventListener('click', click));
});
