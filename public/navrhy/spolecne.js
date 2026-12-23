// Rychlost slov v úvodu (v milisekundách): jak dlouho slovo stojí. Přechod 0,9 s je v spolecne.css.
const STOJI = 2400;
const klid = matchMedia('(prefers-reduced-motion:reduce)').matches;
const fit = () => document.querySelectorAll('.fit').forEach(e => { e.style.fontSize = '100px'; const w = e.parentElement.clientWidth - parseFloat(getComputedStyle(e.parentElement).paddingLeft) * 2; e.style.fontSize = Math.min(100 * w / e.scrollWidth, +e.dataset.max || 9999) + 'px'; });
fit(); document.fonts.ready.then(fit); document.fonts.onloadingdone = fit; addEventListener('resize', fit);
document.querySelectorAll('.slot').forEach(s => { const w = [...s.children]; let i = 0, videt = true; w[0].classList.add('on'); new IntersectionObserver(e => videt = e[0].isIntersecting).observe(s);
  if (!klid) setInterval(() => { if (!videt || document.hidden) return; w.forEach(x => x.classList.remove('out')); w[i].classList.replace('on', 'out'); i = (i + 1) % w.length; w[i].classList.add('on'); }, STOJI + 900); });
document.querySelectorAll('.reel').forEach(r => { const im = [...r.querySelectorAll('img')], b = r.querySelector('button'), l = b.querySelector('b'); let t = 0, i = 0; im[0].classList.add('on');
  const krok = () => { im[i].classList.remove('on'); i = (i + 1) % im.length; im[i].classList.add('on'); };
  b.onclick = () => { if (t) { clearInterval(t); t = 0; l.textContent = 'Pustit zkušební střih'; } else { krok(); t = setInterval(krok, klid ? 2000 : 1000); l.textContent = 'Zastavit'; } }; });
