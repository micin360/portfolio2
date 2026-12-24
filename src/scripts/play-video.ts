/** „Pustit video“ v úvodu: stránka dojede k videu a tam ho spustí. Bez JS je to obyčejná kotva. */
document.querySelector('[data-play-video]')?.addEventListener('click', () => {
  const poster = document.querySelector<HTMLElement>('#ukazka [data-video-src]');
  if (!poster) return;
  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      poster.click();
    },
    { threshold: 0.4 },
  );
  io.observe(poster);
});

export {};
