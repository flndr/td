// The page around the phones: the gallery, the tabs, the sizes, the lists of things to try.
(function () {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* the gallery of today's screens */
  const row = $('#gal .gal-row'), figs = $$('.fig', row), pos = $('#galpos'), nav = $$('#gal [data-g]');
  let cur = 0;
  const near = () => { let b = 0, bd = 1e9; figs.forEach((f, i) => { const d = Math.abs(f.offsetLeft - row.offsetLeft - row.scrollLeft); if (d < bd) { bd = d; b = i; } }); return b; };
  const sync = () => { cur = near(); pos.textContent = (cur + 1) + ' of ' + figs.length; nav[0].disabled = cur === 0; nav[1].disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 4; };
  const go = (d) => { const i = Math.max(0, Math.min(figs.length - 1, near() + d)); row.scrollTo({ left: figs[i].offsetLeft - row.offsetLeft, behavior: 'smooth' }); };
  nav.forEach((b) => b.addEventListener('click', () => go(+b.dataset.g)));
  row.addEventListener('scroll', () => { clearTimeout(row._t); row._t = setTimeout(sync, 60); }, { passive: true });
  row.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } });
  sync();

  /* the legend of the marks, drawn with the mock-ups' own marks */
  const star = '<svg width="9" height="9" viewBox="0 0 24 24" style="display:block" aria-hidden="true"><path fill="currentColor" d="M12 2.5L14.9 8.6L21.5 9.3L16.6 13.8L17.9 20.4L12 17.1L6.1 20.4L7.4 13.8L2.5 9.3L9.1 8.6Z"/></svg>';
  const mk = (inner, s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="display:block" aria-hidden="true">${inner}</svg>`;
  const L = [
    { img: 'missile-seeker-1', lv: 21, pt: '+3', t: '<b>Gold tab with a number.</b> Weapon points to spend on this tower.' },
    { img: 'railgun-plain-1', lv: 13, pt: star + '5', t: '<b>Gold tab with a star.</b> The tower can afford a big choice now: a form, a second weapon or a synergy.' },
    { img: 'cannon-cluster-1', lv: 22, el: 'void', ep: '+5', t: '<b>Tab in the element’s colour,</b> on the element’s mark. Element points to spend.' },
    { img: 'beam-focus-1', lv: 26, ready: 1, t: '<b>Dashed gem.</b> This tower can take an element. It is free.' },
    { img: 'gunner-rapid-1', lv: 40, el: 'fire', t: '<b>No tab.</b> Nothing to spend. Level and element are where they are today.' },
  ];
  $('#legend').innerHTML = L.map((x) => `<li><div class="lg"><img src="img/t/${x.img}.webp" alt="">
      <span class="p-lv" style="left:48px;top:54px">${x.lv}</span>
      ${x.el ? `<span class="p-el" style="left:26px;top:54px;--c:${D.E[x.el].colour}">${mk(D.marks.el[x.el], 10)}</span>` : ''}
      ${x.pt ? `<span class="p-pt" style="left:48px;top:31px">${x.pt}</span>` : ''}
      ${x.ep ? `<span class="p-ep" style="left:26px;top:31px;--c:${D.E[x.el].colour}">${x.ep}</span>` : ''}
      ${x.ready ? `<span class="p-ep is-ready" style="left:26px;top:47px">${mk(D.marks.gem, 10)}</span>` : ''}</div><span>${x.t}</span></li>`).join('');

  /* tables: on a narrow screen each row becomes a small card; its cells carry the column's short name */
  $$('table').forEach((t) => {
    const heads = $$('thead th', t).map((h) => h.textContent.split('·')[0].trim());
    $$('tbody tr', t).forEach((tr) => $$('td', tr).forEach((td, i) => {
      td.dataset.l = heads[i + 1] || '';
      const box = document.createElement('span'); // one box for the cell's words, beside the short name
      while (td.firstChild) box.appendChild(td.firstChild);
      td.appendChild(box);
    }));
  });

  /* the three phones */
  const protos = {}, frames = {};
  const seen = { A: new Set(), B: new Set(), C: new Set() };
  function tick(d) {
    $$(`.dir[data-d="${d}"] .todo li.t`).forEach((li) => { if (li.dataset.ev.split(' ').every((e) => seen[d].has(e))) li.classList.add('is-done'); });
  }
  $$('.frame').forEach((f) => {
    const d = f.dataset.d; frames[d] = f;
    protos[d] = makeProto($('.mount', f), d, { board: 'late', onEvent: (n) => { if (!seen[d].has(n)) { seen[d].add(n); tick(d); } } });
  });
  window.PROTO = protos;
  const wide = () => window.innerWidth >= 1250;
  function layout() {
    for (const d in frames) {
      const f = frames[d];
      let k;
      if (f.classList.contains('is-full')) k = Math.min(window.innerWidth / 390, (window.innerHeight - 40) / 590);
      else if (wide()) k = 1;
      else { const w = f.parentElement.clientWidth || window.innerWidth; k = Math.min(1.12, w / 390); }
      f.style.setProperty('--k', String(Math.max(0.5, Math.round(k * 1000) / 1000)));
    }
  }
  function show(d) {
    $$('.dirtabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.d === d)));
    $$('.dir').forEach((a) => a.classList.toggle('is-on', a.dataset.d === d));
    layout();
  }
  $$('.dirtabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.d)));
  $('.dirtabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const ds = ['A', 'B', 'C'], i = ds.indexOf($('.dirtabs [aria-selected="true"]').dataset.d), n = ds[(i + (e.key === 'ArrowRight' ? 1 : 2)) % 3];
    show(n); $(`.dirtabs [data-d="${n}"]`).focus();
  });
  function setFull(d, on) {
    for (const k in frames) frames[k].classList.toggle('is-full', on && k === d);
    document.documentElement.classList.toggle('is-locked', on);
    layout();
  }
  $$('.dir').forEach((a) => {
    const d = a.dataset.d;
    $$('[data-board]', a).forEach((b) => b.addEventListener('click', () => {
      $$('[data-board]', a).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      protos[d].reset(b.dataset.board);
    }));
    $('[data-reset]', a).addEventListener('click', () => {
      protos[d].reset($('[data-board][aria-pressed="true"]', a).dataset.board);
      seen[d] = new Set();
      $$('.todo li.t', a).forEach((li) => li.classList.toggle('is-done', false));
    });
    $$('[data-full]', a).forEach((b) => b.addEventListener('click', () => setFull(d, b.dataset.full === '1')));
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setFull('', false); });
  window.addEventListener('resize', layout);
  layout();
})();
