// Outlet bias ratings. Each rater is normalised to a 7-point scale (-3 far left .. +3 far right)
// and averaged, the same approach Ground News takes. Sample data; production needs licensed feeds.
(function () {
  const LABELS = ['Far left', 'Left', 'Lean left', 'Center', 'Lean right', 'Right', 'Far right'];
  const COLORS = ['#2f5fd0', '#4a7be0', '#86a6ee', '#a39c90', '#ee9a93', '#e0605a', '#c23b35'];
  // AllSides 5-point, Ad Fontes bias bands, MBFC categories -> -3..+3
  const AS = { 'Left': -2, 'Lean Left': -1, 'Center': 0, 'Lean Right': 1, 'Right': 2 };
  const AF = { 'Most Extreme Left': -3, 'Hyper-Partisan Left': -2, 'Skews Left': -1, 'Middle': 0, 'Skews Right': 1, 'Hyper-Partisan Right': 2, 'Most Extreme Right': 3 };
  const MB = { 'Extreme Left': -3, 'Left': -2, 'Left-Center': -1, 'Least Biased': 0, 'Right-Center': 1, 'Right': 2, 'Extreme Right': 3 };
  const OUTLETS = [
    { name: 'The Guardian', domains: ['theguardian.com'], handles: ['@theguardian.com'], allsides: 'Left', adfontes: 'Skews Left', mbfc: 'Left-Center' },
    { name: 'BBC News', domains: ['bbc.co.uk', 'bbc.com'], handles: [], allsides: 'Center', adfontes: 'Middle' },
    { name: 'Reuters', domains: ['reuters.com'], handles: ['@reuters.com'], allsides: 'Center', adfontes: 'Middle', mbfc: 'Least Biased' },
    { name: 'The Independent', domains: ['independent.co.uk'], handles: [], allsides: 'Lean Left' },
    { name: 'The Telegraph', domains: ['telegraph.co.uk'], handles: [], allsides: 'Center' },
    { name: 'Daily Mail', domains: ['dailymail.co.uk'], handles: [], allsides: 'Lean Right' }
  ];
  const rate = (o) => {
    const parts = [];
    if (o.allsides in AS) parts.push(['AllSides', o.allsides, AS[o.allsides]]);
    if (o.adfontes in AF) parts.push(['Ad Fontes', o.adfontes, AF[o.adfontes]]);
    if (o.mbfc in MB) parts.push(['MBFC', o.mbfc, MB[o.mbfc]]);
    if (!parts.length) return null;
    const avg = parts.reduce((s, p) => s + p[2], 0) / parts.length, i = Math.max(0, Math.min(6, Math.round(avg) + 3));
    return { outlet: o.name, score: avg, label: LABELS[i], color: COLORS[i], side: i < 3 ? 'left' : i > 3 ? 'right' : 'centre',
      detail: o.name + ' · ' + LABELS[i] + ' (average of ' + parts.map(p => p[0] + ': ' + p[1]).join(', ') + ')' };
  };
  const host = (d) => String(d || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  window.PaperBias = {
    LABELS, COLORS,
    byDomain(d) { const h = host(d); const o = OUTLETS.find(x => x.domains.some(dm => h === dm || h.endsWith('.' + dm))); return o ? rate(o) : null; },
    byHandle(hd) { const h = String(hd || '').toLowerCase(); const o = OUTLETS.find(x => x.handles.indexOf(h) > -1); return o ? rate(o) : null; },
    byName(n) { const o = OUTLETS.find(x => x.name === n); return o ? rate(o) : null; },
    chip(r, bg, ink) { return { flex: 'none', padding: '1px 6px', borderRadius: '999px', border: '1px solid ' + r.color, background: bg || 'var(--chip)', color: ink || 'var(--ink2)',
      fontFamily: "'IBM Plex Mono', monospace", fontSize: '10px', lineHeight: 1.2, letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap' }; }
  };
})();
