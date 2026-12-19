// Shared Paper post data + helpers, extracted verbatim from Paper v3.dc.html (class members).
// Used by Paper iOS v2 so its feeds render the same posts through Post.dc.html.
window.PaperData = class PaperData {
  constructor(host) { this.host = host; this.state = {}; this.props = {}; }
  setState(u) { const s = typeof u === 'function' ? u(this.state) : u; Object.assign(this.state, s || {}); if (this.host) this.host.forceUpdate(); }
  forceUpdate() { if (this.host) this.host.forceUpdate(); }
  openTag(t) { if (this.host && this.host.pdTag) this.host.pdTag(t); }
  openUser(u, n) { if (this.host && this.host.pdUser) this.host.pdUser(u, n); }
  PIC = {
      banner: 'Denge Beach from Dungness Old Lighthouse.jpg',
      hero: ['Dungeness Old Lighthouse and power station.jpg', 'Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg', 'Old Dungeness Lighthouse.jpg'],
      pinned: ['Dungeness, old lighthouse interior - geograph.org.uk - 428394.jpg', 'Dungeness Old Light and Power Station - geograph.org.uk - 731248.jpg', 'Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg', 'Denge Beach from Dungness Old Lighthouse.jpg', 'Old Dungeness Lighthouse.jpg', 'Dungeness Old Lighthouse and power station.jpg', 'MCTC Darkroom (243824167).jpg', 'Photographic printing BW 645.jpg'],
      longer: ['Dungeness Old Light and Power Station - geograph.org.uk - 731248.jpg', 'Dungeness, old lighthouse interior - geograph.org.uk - 428394.jpg', 'Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg'],
      // subject shots, so a post about a darkroom does not illustrate itself with a lighthouse
      darkroom: 'Darkroom.jpg', darkroom2: 'Dark room.jpg', proofs: 'MCTC Darkroom (243824167).jpg',
      prints: 'Photographic printing BW 645.jpg', enlarger: 'Kuruks Medium format Anlarger.jpg',
      bench: 'Workbench.jpg', dog: 'Boonie the dog, Albuquerque NM.jpg'
  };
  posts(accent) {
    if (this._posts && this._postsA === accent) return this._posts;
    this._postsA = accent; this._posts = this.postData(this.PIC, accent); return this._posts;
  }
  // feed order per chip, as Paper v3 builds BTOPIC
  topics(accent) {
    if (this._bt && this._btA === accent) return this._bt;
    const POSTS = this.posts(accent);
    const bodyText = (p) => ((Array.isArray(p.runs) ? p.runs.map(r => r.text + (r.kids ? r.kids.map(k => k.text).join('') : '')).join('') : (p.text || '')) + ' ' + (p.name || '')).toLowerCase();
    const pick = (re) => POSTS.home.slice(0, POSTS.homeBase).map((p, i) => [p, i]).filter(([p]) => re.test(bodyText(p))).map(([, i]) => i);
    const inFeed = (k) => POSTS.home.map((p, i) => [p, i]).filter(([p]) => (p.feeds || []).includes(k)).map(([, i]) => i);
    const topicMix = (k, re) => { const a = inFeed(k), b = pick(re).filter(i => !a.includes(i)), o = []; while (a.length || b.length) { if (a.length) o.push(a.shift()); if (a.length) o.push(a.shift()); if (b.length) o.push(b.shift()); } return o; };
    const blend = (...ks) => { const ls = ks.map(inFeed), o = []; while (ls.some(l => l.length)) ls.forEach(l => { if (l.length) o.push(l.shift()); }); return o; };
    const BTOPIC = {
      // posts from followed tags surface early in For You, labelled with the tag
      'For You': (() => { const n = POSTS.homeBase, o = [...Array(n).keys()].filter(i => i !== n - 1 && i !== 18); o.splice(0, 0, n - 1); o.splice(4, 0, 18); const c = POSTS.ctxIdx || []; [1, 3, 6, 9, 12].forEach((at, k) => { if (c[k] != null) o.splice(at, 0, c[k]); }); return o; })(),
      'Quiet Posters': topicMix('Quiet Posters', /bench|tide|shingle|proof|darkroom|floss|rocks|socks|kettle|sandwich|backgrounds/),
      'Sport': topicMix('Sport', /nfl|fiba|world cup|season|bench|heel turn|crowd|game/),
      'Screens': topicMix('Screens', /harry potter|episode|season|filler|game|rpg|backgrounds/),
      'Harbour Watch': topicMix('Harbour Watch', /harbour|tide|shingle|sediment|seawall|dungeness|survey/),
      'Expired Film': topicMix('Expired Film', /expired|portra|proofs?\b|darkroom|contact sheet|35mm|emulsion|half-frame/),
      'Discover': (() => { const b = pick(/nfl|fiba|potter|season|game|wwe|crowd|train|pressing|episode/), m = blend('Sport', 'Screens', 'Harbour Watch', 'Expired Film', 'Quiet Posters').slice(0, 30), o = []; while (b.length || m.length) { if (b.length) o.push(b.shift()); if (m.length) o.push(m.shift()); if (m.length) o.push(m.shift()); } return o; })()
    };
    this._btA = accent; this._bt = BTOPIC; return BTOPIC;
  }
  TAG_KW = { '#fediverse': ['#fediverse', 'fediverse', 'activitypub'], '#atproto': ['#atproto', 'atproto', 'at protocol'], '#design': ['#design', 'design review', 'corner radii'], '#cfb': ['#cfb', 'college football'], '#nfl': ['#nfl', ' nfl '], '#nba': ['#nba', 'celtics', 'knicks'], '#portugal': ['#portugal', 'portugal'], '#apple': ['#apple', 'iphone', 'macbook', 'apple watch'], '#expiredfilm': ['#expiredfilm', 'expired', 'portra', 'darkroom'], '#dungeness': ['#dungeness', 'dungeness', 'shingle'], '#tidetables': ['#tidetables', 'tide'], '#coldwater': ['#coldwater', 'cold water', 'swim'], '#harbour': ['#harbour', 'harbour', 'seawall'] };
  tagPosts(tag, accent) {
    const P = this.posts(accent), tl = String(tag || '').toLowerCase(), kw = this.TAG_KW[tl] || [tl];
    const txt = (p) => (Array.isArray(p.runs) ? p.runs.map(r => r.text + (r.kids ? r.kids.map(k => k.text).join('') : '')).join('') : (p.text || '')).toLowerCase();
    const seen = new Set(), hits = [].concat(P.home, P.following, P.own, P.tagged || []).filter(p => { if (!p || seen.has(p)) return false; seen.add(p); const b = txt(p); return kw.some(k => b.includes(k)); });
    hits.sort((a, b) => (txt(b).includes(tl) ? 1 : 0) - (txt(a).includes(tl) ? 1 : 0));
    return hits.slice(0, 8);
  }
  feed(key, accent) {
    const POSTS = this.posts(accent);
    if (key === 'Friends') return POSTS.following;
    const BT = this.topics(accent);
    return (BT[key] || []).map(i => POSTS.home[i]).filter(Boolean);
  }
  EMOJI_FONT = 'var(--emoji, "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif)';
  NOTO3D = 'assets/emoji3d/emoji_u';
  e3d(ch) {
    const cps = Array.from(String(ch || '')).map(c => c.codePointAt(0)).filter(cp => cp !== 0xfe0f).map(cp => cp.toString(16)).join('_');
    if (!cps) return {};
    // only swap to the 3D art once it has loaded; missing art keeps the font glyph
    const ok = (this._e3dOk = this._e3dOk || {});
    if (!(cps in ok)) {
      ok[cps] = false;
      const im = new Image();
      im.onload = () => { ok[cps] = true; clearTimeout(this._e3dT); this._e3dT = setTimeout(() => this.forceUpdate(), 60); };
      im.onerror = () => { ok[cps] = false; };
      im.src = this.NOTO3D + cps + '.png';
    }
    if (!ok[cps]) return {};
    return { backgroundImage: "url('" + this.NOTO3D + cps + ".png')", backgroundSize: 'var(--e3dsize, 0 0)', backgroundRepeat: 'no-repeat', backgroundPosition: 'center', color: 'var(--e3dcolor, currentColor)' };
  }
  emoSplit(s) { try { return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), x => x.segment); } catch (e) { return Array.from(s); } }
  withHeart(r) { if (r.some(([e]) => e === '❤️')) return r; const s = r.reduce((a, [, n]) => a + n, 0); return s ? [['❤️', Math.max(2, Math.round(s * 1.5))], ...r] : r; }
  photo(file, w) {
    return "center/cover no-repeat url('assets/media/" + String(file).replace(/[^\w.-]+/g, '_').replace(/\.(jpe?g|png)$/i, '.avif').replace(/^(Muybridge|Newtons_cradle|Rotating_earth|Lighthouse|Beach_sea_wave)(.*)\.gif$/i, '$1$2.webp').replace(/^(Waves-1013354.*)\.webm$/i, '$1.mp4').replace(/\.webm$/i, (globalThis.__vext = globalThis.__vext || (typeof document !== 'undefined' && document.createElement('video').canPlayType('video/webm; codecs="vp9, opus"') === 'probably' ? '.webm' : '.mp4'))) + "?width=" + (w || 900) + "')";
  }

  FACE_STYLE = {
    '@mara.paper.social': 'notionists', '@waynetsai@thelongshore.org': 'open-peeps',
    '@leticia.bsky.social': 'personas', '@mikeoneal.blacksky.app': 'avataaars',
    '@priyaraman.photo': 'micah', '@ines@photog.social': 'notionists',
    '@theoruiz.dev': 'bottts', '@deshawn.bsky.social': 'avataaars',
    '@rosab@hoops.social': 'big-smile', '@katfeld.bsky.social': 'lorelei',
    '@nnamdi@fieldnotes.science': 'open-peeps', '@hana@anime.moe': 'lorelei',
    '@guspyle.bsky.social': 'fun-emoji', '@bex@parents.town': 'big-smile',
    '@tomaszreid.bsky.social': 'personas', '@della@photog.social': 'notionists',
    '@sam.harbourreview.org': 'avataaars', '@kentshoreline.org': 'bottts',
    '@harbourreview.org': 'pixel-art', '@dana@writing.exposed': 'open-peeps',
    '@omarsaleh.travel': 'micah', '@jules@tapedeck.fm': 'pixel-art',
    '@ruthie@slam.social': 'adventurer', '@kenji.bsky.social': 'adventurer'
  };
  FACE_POOL = ['notionists', 'lorelei', 'avataaars', 'personas', 'big-smile', 'micah', 'open-peeps', 'adventurer', 'fun-emoji', 'pixel-art'];
  // display names alias onto the handle, so a name-seeded surface and a handle-seeded one
  // resolve to the same face for the same person
  FACE_ALIAS = {
    'Mara Okonjo': '@mara.paper.social', 'Mara Osei': '@mara.paper.social', 'Wayne Tsai': '@waynetsai@thelongshore.org',
    'Leticia Gonzales': '@leticia.bsky.social', 'Michael O\u2019Neal': '@mikeoneal.blacksky.app',
    'Priya Raman': '@priyaraman.photo', 'Ines Whitlock': '@ines@photog.social', 'Theo Ruiz': '@theoruiz.dev',
    'DeShawn Carter': '@deshawn.bsky.social', 'Deshawn Price': '@deshawn.bsky.social',
    'Rosa Beltr\u00e1n': '@rosab@hoops.social', 'Kat Feld': '@katfeld.bsky.social',
    'Nnamdi Eze': '@nnamdi@fieldnotes.science', 'Hana Ito': '@hana@anime.moe',
    'Gus Pyle': '@guspyle.bsky.social', 'Bex Halloran': '@bex@parents.town',
    'Omar Saleh': '@omarsaleh.travel', 'Jules Mbeki': '@jules@tapedeck.fm',
    'Ruthie Dunlap': '@ruthie@slam.social', 'Kenji Alvarez': '@kenji.bsky.social',
    'Tomasz Reid': '@tomaszreid.bsky.social', 'Della Nwankwo': '@della@photog.social',
    'Sam Idris': '@sam.harbourreview.org', 'Kent Shoreline': '@kentshoreline.org',
    'Harbour Review': '@harbourreview.org', 'Dana Ferreira': '@dana@writing.exposed',
    // short and per-network handles for the same people
    '@mara': '@mara.paper.social', '@mara.paper@paper.social': '@mara.paper.social', '@mara@coast.social': '@mara.paper.social',
    '@wayne': '@waynetsai@thelongshore.org', '@wayne.longshore.org': '@waynetsai@thelongshore.org',
    '@leticia': '@leticia.bsky.social', '@priya': '@priyaraman.photo', '@priya.bsky.social': '@priyaraman.photo',
    '@theo.bsky.social': '@theoruiz.dev', '@theo.builds': '@theoruiz.dev',
    '@tomasz.bsky.social': '@tomaszreid.bsky.social',
    '@della.bsky.social': '@della@photog.social', '@della.paper.art': '@della@photog.social',
    '@sam': '@sam.harbourreview.org', '@shoreline': '@kentshoreline.org',
    '@harbourreview': '@harbourreview.org', '@dana': '@dana@writing.exposed',
    'Kwame Asante': '@kwame.papersns.social', 'Desmond Achebe': '@dez@vinyl.club', 'Odette Mensah': '@odette.paper.social', 'Clarence Abbott': '@grandpaclarence.papersns.social', 'Aaliyah Brooks': '@curlsandcode.dev', 'Rin Nakamura': '@rin.computer', 'Nia Campbell': '@nia@nightshift.social', 'Bjørn Haugen': '@bjornbuilds.bsky.social', 'Fen Gallagher': '@fen.boats', 'Lou Ellen Pike': '@rodeolou.bsky.social', 'Mele Tupou': '@saltymele.bsky.social', 'Harjit Sandhu': '@chaiandchess.paper.art', 'Marguerite Fell': '@nanmarguerite@knitting.social', 'Juniper Vale': '@mossgoblin@toot.cafe', 'Pixie Marlowe': '@pixelpixie@mastodon.art', 'Kiki Adebayo': '@kikiadebayo.xyz', 'Tamsin Okafor': '@tamsin@scholar.social', 'Sofía Marín': '@sofiareads@shelves.club', 'Yasmin Haddad': '@yasmin.bsky.social', 'Zainab Bello': '@zee@velo.town', 'Dami Ogunleye': '@dami.lol', 'Gurpreet Bains': '@gp@spokes.social', 'Amira Khalil': '@amirabakes.bsky.social'
  };
  faceUrl(seed) { const m = this.MEMOJI[seed] || this.MEMOJI[this.FACE_ALIAS[seed]]; return m ? m[0] : this.faceUrlRaw(seed); }
  faceUrlRaw(seed) {
    let s = String(seed || 'paper');
    s = this.FACE_ALIAS[s] || s;
    let style = this.FACE_STYLE[s];
    if (!style) {
      let n = 0; for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) % 9973;
      style = this.FACE_POOL[n % this.FACE_POOL.length];
    }
    return 'assets/avatars/' + style + '/' + String(s).replace(/\.(paper\.social|paper\.art|papersns\.social)$/, '.paper').replace(/[^\w.-]+/g, '_') + '.svg';
  }
  MEMOJI = {
    '@dame.papersns.social': ['memoji/dame.png', '#c9d6e4'],
    '@guspyle.bsky.social': ['memoji/gus.png', '#e3dccb'], '@bex@parents.town': ['memoji/bex.png', '#dfe5dc'],
    '@kenji.bsky.social': ['memoji/kenji.png', '#d9e1e6'], '@ana.tidewrite.com': ['memoji/ana.png', '#e9dccf'],
    '@callum@footy.social': ['memoji/callum.png', '#dde0ea'], '@noor.papersns.social': ['memoji/noor.png', '#e6dde4'],
    '@kwame.papersns.social': ['memoji/kwame.png', '#e3dccb'], '@dez@vinyl.club': ['memoji/desmond.png', '#dfe5dc'], '@odette.paper.social': ['memoji/odette.png', '#d9e1e6'], '@grandpaclarence.papersns.social': ['memoji/clarence.png', '#e9dccf'], '@curlsandcode.dev': ['memoji/aaliyah.png', '#dde0ea'], '@rin.computer': ['memoji/rin.png', '#e6dde4'], '@nia@nightshift.social': ['memoji/nia.png', '#e3dccb'], '@bjornbuilds.bsky.social': ['memoji/bjorn.png', '#dfe5dc'], '@fen.boats': ['memoji/fen.png', '#d9e1e6'], '@rodeolou.bsky.social': ['memoji/lou.png', '#e9dccf'], '@saltymele.bsky.social': ['memoji/mele.png', '#dde0ea'], '@chaiandchess.paper.art': ['memoji/harjit.png', '#e6dde4'], '@nanmarguerite@knitting.social': ['memoji/marguerite.png', '#e3dccb'], '@mossgoblin@toot.cafe': ['memoji/juniper.png', '#dfe5dc'], '@pixelpixie@mastodon.art': ['memoji/pixie.png', '#d9e1e6'], '@kikiadebayo.xyz': ['memoji/kiki.png', '#e9dccf'], '@tamsin@scholar.social': ['memoji/tamsin.png', '#dde0ea'], '@sofiareads@shelves.club': ['memoji/sofia.png', '#e6dde4'], '@yasmin.bsky.social': ['memoji/yasmin.png', '#e3dccb'], '@zee@velo.town': ['memoji/zainab.png', '#dfe5dc'], '@dami.lol': ['memoji/dami.png', '#d9e1e6'], '@gp@spokes.social': ['memoji/gurpreet.png', '#e9dccf'], '@amirabakes.bsky.social': ['memoji/amira.png', '#dde0ea']
  };
  face(seed) {
    const m = this.MEMOJI[seed] || this.MEMOJI[this.FACE_ALIAS[seed]];
    if (m) return "url('" + m[0] + "') center 62% / 84% no-repeat, " + m[1];
    return "center/cover no-repeat url('" + this.faceUrl(seed) + "')";
  }
  // avatars arrive either as a bare image URL or as a ready background value from face()
  avBg(a) { return /url\(/.test(a) ? a : "center/cover no-repeat url('" + a + "')"; }

  purl(file, w) {
    return 'assets/media/' + String(file).replace(/[^\w.-]+/g, '_').replace(/\.(jpe?g|png)$/i, '.avif').replace(/^(Muybridge|Newtons_cradle|Rotating_earth|Lighthouse|Beach_sea_wave)(.*)\.gif$/i, '$1$2.webp').replace(/^(Waves-1013354.*)\.webm$/i, '$1.mp4').replace(/\.webm$/i, (globalThis.__vext = globalThis.__vext || (typeof document !== 'undefined' && document.createElement('video').canPlayType('video/webm; codecs="vp9, opus"') === 'probably' ? '.webm' : '.mp4'))) + '?width=' + (w || 900);
  }

  postIc(os) {
    return {
      seal: this.ico(os, 'seal-check', true), play: this.ico(os, 'play', true), hash: this.ico(os, 'hash', true),
      pip: this.ico(os, 'picture-in-picture', true),
      info: this.ico(os, 'info', false), eyeSlash: this.ico(os, 'eye-slash', false),
      warningDiamond: this.ico(os, 'warning-diamond', false), x: this.ico(os, 'x', false),
      globe: this.ico(os, 'globe-simple', false), reply: this.ico(os, 'chat-teardrop-text', false),
      share: this.ico(os, 'share-network', false),
      heart: this.ico(os, 'hand-heart', false), heartF: this.ico(os, 'hand-heart', true),
      save: this.ico(os, 'bookmark-simple', false), saveF: this.ico(os, 'bookmark-simple', true),
      plus: this.ico(os, 'plus', false), dots: this.ico(os, 'dots-three', true), apple: this.ico(os, 'apple-logo', true),
      pause: this.ico(os, 'pause', true),
      repeat: this.ico(os, 'repeat', false), quotes: this.ico(os, 'quotes', false),
      dotsThree: this.ico(os, 'dots-three', true), link: this.ico(os, 'link', false),
      bellSlash: this.ico(os, 'bell-slash', false), warning: this.ico(os, 'warning', false),
      userPlus: this.ico(os, 'user-plus', false), hourglass: this.ico(os, 'hourglass', false),
      check: this.ico(os, 'check', false), userCheck: this.ico(os, 'user-check', true), users: this.ico(os, 'users', true), hourglassF: this.ico(os, 'hourglass', true), bookOpen: this.ico(os, 'book-open-text', false),
      camera: this.ico(os, 'camera', false), wave: this.ico(os, 'waveform', false), thread: this.ico(os, 'thread', false),
      caretDown: this.ico(os, 'caret-down', false), caretUp: this.ico(os, 'caret-up', false), cc: this.ico(os, 'closed-captioning', false),
      live: this.ico(os, 'live', false), chev: this.ico(os, 'caret-right', false)
    };
  }

  postData(PIC, accent) {
    const U = (f, w) => this.purl(f, w);
    // Wikimedia Commons, CC-licensed: Waves-1013354 (Dingle Peninsula, CC BY-SA), Ocean waves (CC BY-SA 3.0),
    // Waves of the sea (CC BY-SA 4.0), Overhead view of waves on the shore (CC BY 3.0),
    // Time-lapse of lighthouse and Milky Way (CC BY 3.0), Beach sea wave.gif, Lighthouse.gif
    const MEDIA = {
      waves: this.purl('Waves-1013354, Dingle Peninsula, Co. Kerry, Ireland.webm').split('?')[0],
      ocean: this.purl('Ocean waves.webm').split('?')[0],
      seaWaves: this.purl('Waves of the sea (Video).webm').split('?')[0],
      shore: this.purl('Overhead view of waves on the shore.webm').split('?')[0],
      nightLight: this.purl('Time-lapse of lighthouse and Milky Way.webm').split('?')[0],
      gifWave: this.purl('Beach sea wave.gif').split('?')[0],
      gifLight: this.purl('Lighthouse.gif').split('?')[0],
      hockey: this.purl('Simon Edvinsson empty net goal.webm').split('?')[0]
    };
    const av = i => this.photo(PIC.pinned[i], 120);
    const fa = handle => this.face(handle);
    const R = (t, emo) => this.linkify(t, (this._accentInk || accent), (tg) => this.openTag(tg), (u) => this.openUser(u), emo);
    const mara = { name: 'Mara Okonjo', handle: '@mara.paper.social', avatar: fa('@mara.paper.social'), verified: true };
    // custom emoji as federated with the note (BlobCats, Apache-2.0, see emoji/LICENSE-blobcats.txt)
    const MIO_EMOJI = { blobcat: 'emoji/blobcat.png', blobcat_camera: 'emoji/blobcat_camera.png', blobcat_coffee: 'emoji/blobcat_coffee.png', blobcat_cozy: 'emoji/blobcat_cozy.png', blobcat_aww: 'emoji/blobcat_aww.png' };
    const mio = { name: 'Mio Takeda', handle: '@mio@misskey.io', avatar: fa('@mio@misskey.io') };
    const wayne = { name: 'Wayne Tsai', handle: '@waynetsai@thelongshore.org', avatar: fa('@waynetsai@thelongshore.org') };
    const leti = { name: 'Leticia Gonzales', handle: '@leticia.bsky.social', avatar: fa('@leticia.bsky.social') };
    const mike = { name: 'Michael O’Neal', handle: '@mikeoneal.blacksky.app', avatar: fa('@mikeoneal.blacksky.app') };
    const priya = { name: 'Priya Raman', handle: '@priyaraman.photo', avatar: fa('@priyaraman.photo'), verified: true };
    const ines = { name: 'Ines Whitlock', handle: '@ines@photog.social', avatar: fa('@ines@photog.social') };
    const theo = { name: 'Theo Ruiz', handle: '@theoruiz.dev', avatar: fa('@theoruiz.dev') };
    const deshawn = { name: 'DeShawn Carter', handle: '@deshawn.bsky.social', avatar: fa('@deshawn.bsky.social') };
    const rosa = { name: 'Rosa Beltrán', handle: '@rosab@hoops.social', avatar: fa('@rosab@hoops.social') };
    const kat = { name: 'Kat Feld', handle: '@katfeld.bsky.social', avatar: fa('@katfeld.bsky.social') };
    const nnamdi = { name: 'Nnamdi Eze', handle: '@nnamdi@fieldnotes.science', avatar: fa('@nnamdi@fieldnotes.science') };
    const hana = { name: 'Hana Ito', handle: '@hana@anime.moe', avatar: fa('@hana@anime.moe') };
    const gus = { name: 'Gus Pyle', handle: '@guspyle.bsky.social', avatar: fa('@guspyle.bsky.social') };
    const bex = { name: 'Bex Halloran', handle: '@bex@parents.town', avatar: fa('@bex@parents.town') };
    const omar = { name: 'Omar Saleh', handle: '@omarsaleh.travel', avatar: fa('@omarsaleh.travel') };
    const jules = { name: 'Jules Mbeki', handle: '@jules@tapedeck.fm', avatar: fa('@jules@tapedeck.fm') };
    const ruthie = { name: 'Ruthie Dunlap', handle: '@ruthie@slam.social', avatar: fa('@ruthie@slam.social') };
    const kenji = { name: 'Kenji Alvarez', handle: '@kenji.bsky.social', avatar: fa('@kenji.bsky.social') };
    const sela = { name: 'Sela Hartono', handle: '@sela.bsky.social', avatar: fa('@sela.bsky.social') };

    const home = [
      { ...kat, when: '9m', kind: 'text', replies: '6',
        cw: 'Long thread about my grandfather\u2019s funeral',
        runs: R('He kept every negative he ever shot in a biscuit tin. We found forty years of the same back garden in there, in order, labelled by season.'),
        sum: 'Replies are other people finding their own family negatives in tins, boxes and one freezer.',
        thread: [
          { who: 'Priya Raman', when: '4m', best: true, text: 'The labelling is the part that gets me. He knew someone would look one day.' },
          { who: 'Jules Mbeki', when: '7m', text: 'Found my aunt\u2019s in a freezer. Still printable, somehow.' }
        ],
        reacts: [['🥹', 31], ['👏', 8]] },
      { ...theo, when: '22m', kind: 'photo', ratio: '4 / 3', replies: '9',
        sensitive: true, sensitiveReason: 'injury',
        shots: [U(PIC.enlarger, 800)],
        alt: 'A bandaged left forearm resting on a darkroom bench beside a stainless developing tank.',
        runs: R('Second-degree from the fixer tray. Healing fine, don\u2019t panic.'),
        sum: 'Replies are safety advice, two similar scars and one argument about tray tongs.',
        thread: [
          { who: 'Mara Okonjo', when: '11m', best: true, text: 'Tongs. Every time. I learned this the same way you just did.' },
          { who: 'Kenji Alvarez', when: '18m', text: 'Glad it is healing. That tray is hotter than people think.' }
        ],
        reacts: [['🥹', 22], ['👏', 5]] },
      { ...ruthie, when: '48m', kind: 'photo', ratio: '4 / 3', replies: '12',
        cw: 'Darlington, final ten laps', cwKind: 'spoiler', cwSubject: 'NASCAR',
        sensitive: true, sensitiveReason: 'finish photo',
        shots: [U(PIC.hero[1], 800)],
        alt: 'Two stock cars side by side at the start-finish line, the leader half a car length ahead.',
        runs: R('Larson held the bottom groove for twelve laps and nobody had an answer for it.'),
        sum: 'Replies argue about the restart and whether the bottom groove was ever losing.',
        thread: [
          { who: 'Deshawn Price', when: '20m', best: true, text: 'That bottom lane was never giving it up. The restart decided it.' },
          { who: 'Gus Pyle', when: '35m', text: 'Watched it twice. Still do not know how he held that line.' }
        ],
        reacts: [['🔥', 36], ['👏', 7]] },
      { ...mio, when: '6m', kind: 'text', replies: '4',
        runs: R('$[x2 **Darkroom open day**] :blobcat_camera: :film_roll:\nThis Saturday, $[unixtime 1791712800]. Bring ~~nothing~~ $[bg.color=f5c542 one roll] and we will develop it with you.\n> Last time three people brought slide film. $[blur Please do not bring slide film.]\nChemistry is `C-41`, timings are on the wall, coffee is on us :blobcat_coffee: $[tada 🎞️]\nexpired film storage search', MIO_EMOJI),
        sum: 'Replies ask about parking and whether black-and-white is welcome.',
        thread: [
          { who: 'Priya Raman', when: '4m', text: 'Is black-and-white welcome or is it colour only this time?' },
          { who: 'Mio Takeda', when: '2m', text: 'Both. We have a separate tank for **HC-110**.' }
        ],
        reacts: [['👏', 14], ['🥹', 3]] },
      { ...deshawn, when: '4m', kind: 'text', replies: '18',
        runs: R('First Sunday of the season and the whole day is gone. Four games on, none of them finished, and I have opinions about all of them. #NFL'),
        sum: 'Replies are early-season takes and one argument about whether week one tells you anything at all.',
        thread: [
          { who: 'Ruthie Dunlap', when: '2m', text: 'Week one is a coin flip with a broadcast deal. Ask me again in October.' },
          { who: 'Kenji Alvarez', when: '18m', best: true, text: 'The offensive line held for once, and that is the only thing from today I would bet on repeating.' }
        ],
        reacts: [['🔥', 24], ['👏', 6]] },
      { ...gus, when: '8m', kind: 'photo', ratio: '4 / 3', replies: '12',
        alt: 'A tan terrier sitting beside an empty plate on a kitchen floor, looking up at the camera.',
        shots: [U(PIC.dog, 800)],
        runs: R('Asked him to guard the sandwich. He guarded it so hard it is gone.'),
        sum: 'Replies are photos of other unreliable dogs. Nobody defends him.',
        thread: [
          { who: 'Bex Halloran', when: '3m', best: true, text: 'That is not a guilty face. That is a face with a plan for the next sandwich.' },
          { who: 'Kenji Alvarez', when: '6m', text: 'Mine once guarded a whole roast chicken. Same expression exactly.' }
        ],
        reacts: [['🥹', 58], ['🔥', 11]] },
      { ...omar, when: '35m', kind: 'video', dur: '0:43', vlabel: 'video · 16:9', replies: '11',
        alt: 'A handheld shot walking along a shingle ridge, waves breaking to the right of frame.',
        video: MEDIA.ocean, vposter: U(PIC.hero[2], 900),
        runs: R('Forty minutes of walking for this. Sound on, and pop it out if you are scrolling.'),
        sum: 'Replies ask where it was shot and whether the wind ruined the audio. It did not.',
        thread: [
          { who: 'Mara Okonjo', when: '12m', best: true, text: 'This is the stretch past the old light. Best hour of the day for it.' },
          { who: 'Jules Mbeki', when: '28m', text: 'The wind is doing more for this than any soundtrack would.' }
        ],
        reacts: [['🌊', 42], ['👏', 9]] },
      { ...hana, when: '26m', kind: 'text', replies: '8',
        runs: R('Saw the restoration print last night. The keeper is ||Marguerite||, and she ||rigged the lamp herself||. Nothing else about it is a surprise.'),
        sum: 'Replies keep the same courtesy and hide their own names and endings behind pipes.',
        thread: [
          { who: 'Kat Feld', when: '9m', best: true, text: 'Thank you for piping that. I am three episodes behind.' },
          { who: 'Omar Saleh', when: '15m', text: 'The lamp detail is the best part of the whole thing.' }
        ],
        reacts: [['🔥', 14], ['🥹', 3]] },
      { ...hana, when: '1h', kind: 'gif', ratio: '4 / 3', replies: '5',
        alt: 'A looping clip of a wave curling over and falling back, two seconds long.',
        gif: MEDIA.gifWave, glabel: 'reaction · 2s loop',
        runs: R('Me, every time someone says the season is filler.'),
        sum: 'Replies are counter-gifs. The thread turns into a loop war almost immediately.',
        thread: [
          { who: 'Kenji Alvarez', when: '20m', text: 'Filler is where the character work hides. I will die on this.' },
          { who: 'Kat Feld', when: '50m', best: true, text: 'Three of the best episodes ever made were officially filler. Case closed.' }
        ],
        reacts: [['🔥', 19], ['🥹', 4]] },
      { ...jules, when: '2h', kind: 'carousel', ratio: '4 / 3', replies: '7',
        alt: 'Four sleeve-art proofs side by side, each a slightly different ink density.',
        shots: [U(PIC.prints, 800), U(PIC.bench, 800), U(PIC.proofs, 800), U(PIC.enlarger, 800)],
        runs: R('Sleeve art proofs for the reissue. Four passes, and the third one is the keeper.'),
        sum: 'Replies vote between passes three and four. Pass three wins comfortably.',
        thread: [
          { who: 'Priya Raman', when: '40m', best: true, text: 'Three. The ink sits differently and you can see the grain in the shadows.' },
          { who: 'Theo Ruiz', when: '1h', text: 'Four is cleaner but three is the one you would pick up in a shop.' }
        ],
        reacts: [['👏', 26], ['🤔', 5]] },
      { ...rosa, when: '12m', kind: 'text', replies: '9',
        runs: R('France v USA in the Women\u2019s World Cup and the third quarter settled it again. The bench run was the whole game. #FIBA'),
        sum: 'Replies agree the bench decided it and argue about the officiating in the second half.',
        thread: [
          { who: 'DeShawn Carter', when: '5m', text: 'France were level at the half and then never got a clean look again.' },
          { who: 'Bex Halloran', when: '9m', best: true, text: 'Eleven points off turnovers in six minutes. That is the run, everything else is noise.' }
        ],
        reacts: [['🔥', 31], ['🫡', 4]] },
      { ...kat, when: '26m', kind: 'text', replies: '64',
        runs: R('The Harry Potter series footage is out and my timeline is two conversations at once: people who grew up with the books and cannot wait, and trans people and their friends who will not hand Rowling another payday while she spends her days campaigning against them. Both of those are on the same page now. #HarryPotter'),
        sum: 'The replies split the way the post describes. A few people are working out whether watching and not paying is a position, and one reply asks people to stop arguing in the quote posts.',
        thread: [
          { who: 'Hana Ito', when: '10m', best: true, text: 'I am trans and I loved those books at eleven. Both things stay true, and I am still not watching it.' },
          { who: 'Gus Pyle', when: '18m', text: 'The cast are doing the press round for a show whose author is a whole separate news cycle. Rough job.' },
          { who: 'Jules Mbeki', when: '22m', text: 'Everyone has already decided. Please take it to the quote posts, not this thread.' }
        ],
        reacts: [['🤔', 41], ['🥹', 12]] },
      { ...gus, when: '44m', kind: 'text', replies: '7',
        runs: R('Told the dentist I floss conceptually. He wrote something down.'),
        sum: 'Replies are jokes. One dental hygienist turns up and is very calm about it.',
        thread: [
          { who: 'Bex Halloran', when: '20m', text: 'Conceptual flossing is what I do the three days before an appointment.' },
          { who: 'Omar Saleh', when: '38m', best: true, text: 'Hygienist here. We always know, and we have decided not to make it weird.' }
        ],
        reacts: [['🥹', 22], ['👏', 5]] },
      { ...omar, when: '8m', kind: 'carousel', ratio: '4 / 3', replies: '9',
        alt: 'Three coastal mornings in sequence: low mist, then flat light, then sun on wet shingle.',
        shots: [U(PIC.hero[0], 800), U(PIC.longer[2], 800), U(PIC.pinned[3], 800)],
        runs: R('Three mornings, one stretch of coast, no plan beyond walking east.'),
        sum: 'Replies ask about the route and one person recognises the second frame.',
        thread: [
          { who: 'Mara Okonjo', when: '4m', best: true, text: 'Second frame is the bank that shifted over winter. It did not look like that in March.' },
          { who: 'Nnamdi Eze', when: '6m', text: 'If you walk it again, note where the shingle steepens. That is the bit we are measuring.' }
        ],
        reacts: [['🌊', 23], ['👏', 7]] },
      { ...nnamdi, when: '1h', kind: 'link', replies: '11',
        runs: R('Someone finally measured the sediment shift instead of estimating it. Forty metres east over one winter, with the survey lines to show it.'),
        sum: 'Replies are about method: two ask how the survey lines were fixed, one notes the gauge outage leaves a gap in the same period.',
        thread: [
          { who: 'Tomasz Reid', when: '25m', best: true, text: 'They re-shot the same twelve transects from 2019, which is why this is worth more than the drone comparisons.' },
          { who: 'Kent Shoreline', when: '48m', text: 'Direction matches what everyone on the beach says. Scale is larger than I would have guessed.' }
        ],
        link: { domain: 'fieldnotes.science', title: 'One winter, forty metres: measuring shingle transport at Dungeness', desc: 'Twelve repeat transects, 2019 to this spring, with raw survey data attached.', img: U(PIC.longer[2], 700) },
        reacts: [['🤔', 18], ['🫡', 7]] },
      { ...hana, when: '2h', kind: 'text', replies: '13',
        runs: R('Three episodes into the new season and the background art is carrying the entire thing. Nobody screenshots the backgrounds.'),
        sum: 'Replies name the background studio and argue about whether the fight choreography is holding up.',
        thread: [
          { who: 'Kenji Alvarez', when: '35m', best: true, text: 'Same background team as the 2019 film, which explains why every interior looks lived in.' },
          { who: 'Kat Feld', when: '1h', text: 'Episode two has a thirty-second shot of a kitchen that is better than most of what I watched last year.' }
        ],
        reacts: [['🌊', 15], ['👏', 9]] },
      { ...kenji, when: '3h', kind: 'poll', replies: '26',
        runs: R('Be honest: which one are you actually finishing this month?'),
        sum: 'The backlog camp is large and unrepentant. One reply makes a case for finishing nothing on purpose.',
        thread: [
          { who: 'Gus Pyle', when: '40m', text: 'I have four in progress and I am starting a fifth tonight. This is who I am.' },
          { who: 'Hana Ito', when: '2h', best: true, text: 'Finishing a game is a scheduling problem, not a taste problem. Nobody wants to hear that.' }
        ],
        poll: { opts: [['The 80-hour RPG', 38], ['The one from 2019', 27], ['Something under 6 hours', 24], ['Nothing, realistically', 11]], total: 1284, left: '9h left' },
        reacts: [['🔥', 12]] },
      { ...ruthie, when: '2h', kind: 'video', dur: '0:09', vlabel: 'video · 16:9', replies: '6',
        alt: 'Phone footage from the stands at an ice hockey game: a player skates the puck into the empty net and the crowd stands up.',
        video: MEDIA.hockey, vposter: 'assets/media/Simon_Edvinsson_empty_net_goal_poster.jpg',
        runs: R('The crowd noise on the empty-net goal, unedited. Watch it small while you scroll, it still works.'),
        sum: 'Replies are about the entrance timing and how much of it is the sound mix.',
        thread: [
          { who: 'DeShawn Carter', when: '30m', best: true, text: 'The pause on the ramp is the whole entrance. Everything after is choreography.' },
          { who: 'Gus Pyle', when: '1h', text: 'Half of that reaction is the building and half is the mix. Both count.' }
        ],
        reacts: [['🔥', 31], ['🫡', 5]] },
      { ...bex, when: '4h', kind: 'text', replies: '15',
        runs: R('Four is old enough to pack her own bag for the weekend and young enough to pack six rocks and no socks.'),
        sum: 'Replies are other parents reporting comparable inventories. One suggests letting the consequences do the teaching.',
        thread: [
          { who: 'Michael O’Neal', when: '1h', best: true, text: 'Let her wear the rocks. One cold morning teaches more than a week of reminding.' },
          { who: 'Leticia Gonzales', when: '3h', text: 'Mine packed a torch, a whistle and one shoe. He was ready for an emergency, not a weekend.' }
        ],
        reacts: [['🥹', 34], ['👏', 8]] },
      { ...priya, when: '18m', kind: 'photo', ratio: '4 / 5',
        alt: 'Dozens of small prints pinned in a grid across a white wall, edges slightly curled.',
        shots: [U(PIC.prints, 900)], replies: '6',
        runs: R('Six months of proofs finally off the floor and onto the wall. #expiredfilm'),
        sum: 'Replies are about the expired stock and the development times, plus one argument about whether a wall of proofs counts as an edit.',
        thread: [
          { who: 'Della Nwankwo', when: '12m', best: true, text: 'Expired film is not one thing. Cold-stored stock from 2011 behaves; a roll that sat in a car for one summer does not.',
            child: { who: 'Priya Raman', text: 'All of this was cold-stored, which explains why the grain is this even.' } },
          { who: 'Mara Okonjo', when: '1h', text: 'Did you push any of it? The shadows are holding better than mine ever do.' },
          { who: 'Wayne Tsai', when: '3h', text: 'Pinning everything up is not an edit, it is an inventory. The edit is what you take down.' }
        ],
        reacts: [['🌊', 12], ['👏', 4]] },
      { ...wayne, when: '41m', kind: 'text', replies: '12',
        runs: R('The council posted the revised seawall spec at 11pm on a Friday, which is how you know somebody read the comments.'),
        sum: 'Two replies dig out the filing and date it; a third points out the late posting is normal practice rather than a signal.',
        thread: [
          { who: 'Dana Ferreira', when: '18m', best: true, text: 'Amended schedule went in 11 November, after the tender window closed. That is the part that moved the cost.',
            preview: { domain: 'planning.kent.gov.uk', title: 'Application 2019/0447 — Harbour seawall, revised specification', desc: 'Amended technical schedule submitted 11 November 2019, after the tender window closed.', pic: 1 } },
          { who: 'Ines Whitlock', when: '30m', text: 'Friday night is when their system publishes the queue. It is not a decision, it is a cron job.' }
        ],
        reacts: [['🤔', 9]] },
      { ...mike, when: '1h', kind: 'carousel', ratio: '4 / 3', replies: '3',
        alt: 'Four frames of the same shingle bank as the light drops, the last one sharp.',
        shots: [U(PIC.hero[1], 800), U(PIC.pinned[3], 800), U(PIC.longer[2], 800), U(PIC.hero[0], 800)],
        runs: R('Four stops along the shingle before the light went. The last one is the only sharp frame.'),
        sum: 'Replies ask about the walk and the light. One argues the third frame is the better photograph.',
        thread: [
          { who: 'Mara Okonjo', when: '22m', text: 'Third one. The last is sharp but the third is the photograph.' },
          { who: 'Priya Raman', when: '2h', text: 'How long is that walk end to end? I keep running out of light halfway.' }
        ],
        reacts: [['🌊', 7], ['🔥', 2]] },
      { ...ines, when: '2h', kind: 'link', replies: '5',
        runs: R('Someone finally wrote the whole thing down in order.'),
        sum: 'Replies are grateful and pedantic in equal measure: two corrections to the timeline, one note that the 2021 hearing is missing.',
        thread: [
          { who: 'Wayne Tsai', when: '35m', best: true, text: 'Good piece, one gap: the 2021 noise hearing is not in the timeline and it is why the second stall lasted as long as it did.' },
          { who: 'Sam Idris', when: '1h', text: 'Finally. I have been sending people four separate PDFs for two years.' }
        ],
        link: { domain: 'thelongshore.org', title: 'Two stalls, four years: the harbour redevelopment in order', desc: 'Every filing, hearing and revised cost estimate between 2018 and today.', img: U(PIC.longer[1], 700) },
        creator: [
          { name: 'Wayne Tsai', handle: '@waynetsai@thelongshore.org', avatar: fa('@waynetsai@thelongshore.org'), domain: 'thelongshore.org', verified: true },
          { name: 'Dana Ferreira', handle: '@dana@writing.exposed', avatar: fa('@dana@writing.exposed'), domain: 'thelongshore.org', verified: true }
        ],
        reacts: [['👏', 14], ['🤔', 3]] },
      { ...leti, when: '3h', kind: 'poll', replies: '22',
        runs: R('Settle this for me: what do you carry expired film in?'),
        sum: 'The fridge-bag camp is winning and unbearable about it. One reply argues the container matters less than the temperature swing.',
        thread: [
          { who: 'Della Nwankwo', when: '40m', best: true, text: 'The bag is not doing the work, the temperature is. Consistent and cool beats sealed and warm every time.' },
          { who: 'Michael O’Neal', when: '1h', text: 'Loose in the pocket, and I have never had a problem, which I assume means I have had many problems.' },
          { who: 'Priya Raman', when: '2h', text: 'Original canister or you will not remember what it is in four years.' }
        ],
        poll: { opts: [['Fridge bag', 46], ['Loose in the pocket', 28], ['Original canister', 19], ['I shoot it fresh', 7]], total: 312, left: '4h left' },
        reacts: [['🥹', 5]] },
      { ...theo, when: '5h', kind: 'video', dur: '0:18', vlabel: 'video · 16:9', replies: '9',
        alt: 'Walking toward the old lighthouse at low tide, water drawing back across the stones.',
        video: MEDIA.seaWaves, vposter: U(PIC.hero[1], 900),
        runs: R('Walked down to the light before the tide turned. Sound on.'),
        sum: 'Replies are about the wind noise and the tide timing.',
        thread: [
          { who: 'Mara Okonjo', when: '48m', text: 'The wind is doing all the work here. I would not cut a second of it.' },
          { who: 'Tomasz Reid', when: '2h', best: true, text: 'You caught it about twenty minutes before the tables say you should have, which is the offset on that stretch.' }
        ],
        reacts: [['🔥', 31], ['👏', 12]] },
      { ...wayne, when: '7h', kind: 'embed', replies: '2',
        runs: R('On repeat while scanning last night.'),
        sum: 'Two replies about the record, one about scanning at night.',
        thread: [
          { who: 'Ines Whitlock', when: '30m', text: 'Track four is the one. It sounds like the power station hum from the beach.' },
          { who: 'Mara Okonjo', when: '4h', text: 'Scanning after midnight is how you end up with forty frames you do not remember choosing.' }
        ],
        embed: { platform: 'spotify', host: 'open.spotify.com', title: 'Shingle (Slow Version)', sub: 'Ana Roux · Low Water EP', dur: '3:42', explicit: true,
          art: U(PIC.hero[2], 240), src: 'https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT' },
        reacts: [['🌊', 6]] },
      { ...ines, when: '9h', kind: 'embed', replies: '6',
        runs: R('Someone put the whole hearing online, unedited, all four hours of it.'),
        sum: 'Replies point at the useful timestamps so nobody has to watch four hours, and one asks who recorded it.',
        thread: [
          { who: 'Wayne Tsai', when: '25m', best: true, text: 'Skip to 2:14:00. That is where the spec change gets discussed and immediately dropped.' },
          { who: 'Dana Ferreira', when: '1h', text: 'Who filmed this? The council minutes for that session are two paragraphs long.' },
          { who: 'Sam Idris', when: '3h', text: 'Four hours and the only decision happens in the last twenty minutes.' }
        ],
        embed: { platform: 'peertube', host: 'framatube.org', title: 'Harbour planning hearing, full recording', sub: 'Shingle & Salt · 412 views', dur: '4:06:31',
          thumb: U(PIC.longer[0], 700), src: 'https://framatube.org/videos/embed/9c9de5e8-0a1e-484a-b099-e80766180a6d' },
        reacts: [['🤔', 11], ['🫡', 2]] },
      { ...leti, when: '11h', kind: 'embed', replies: '4',
        runs: R('This is the tide-offset thread everyone keeps linking.'),
        sum: 'Replies confirm the offset from experience; one asks whether it holds at spring tides.',
        thread: [
          { who: 'Mara Okonjo', when: '1h', text: 'Twenty minutes matches what I get, every time, all year.' },
          { who: 'Kent Shoreline', when: '5h', best: true, text: 'It holds at neaps. At springs it is closer to half an hour and the water comes in faster than you expect.' }
        ],
        embed: { platform: 'bluesky', host: 'bsky.app', name: 'Tomasz Reid', handle: '@tomaszreid.bsky.social', when: '2d', avatar: fa('@tomaszreid.bsky.social'),
          text: 'The published times are for the harbour gauge. The shingle east of the lighthouse runs about twenty minutes behind it. Nobody publishes that offset.',
          counts: [['like', 214], ['boost', 61], ['reply', 18]] },
        reacts: [['👏', 19]] },
      { ...kenji, when: '14m', kind: 'text',
        runs: R("Rebuilt the bike wheel myself for the first time. It is slightly out of true and I love it more than the one the shop built."),
        sum: "Replies are encouragement and one offer to lend a truing stand.",
        thread: [
          { who: "Theo Ruiz", when: '9m', best: true, text: "Slightly out of true is how you know it was built by a person." },
          { who: "Gus Pyle", when: '12m', text: "I have a truing stand gathering dust. Yours if you want it." }
        ],
        reacts: [["👏",18]] },
      { ...hana, when: '35m', kind: 'text',
        runs: R("Rewatched the first season before the new one drops and the pacing is so much slower than I remembered. It works better that way. #anime"),
        sum: "Replies compare first seasons that aged well and a few that did not.",
        thread: [
          { who: "Kenji Alvarez", when: '20m', best: true, text: "Slow first seasons are the ones that hold up. The fast ones feel thin on a rewatch." },
          { who: "Jules Mbeki", when: '28m', text: "The soundtrack is doing half the work in those long scenes and nobody talks about it." }
        ],
        reacts: [["🔥",24],["🥹",5]] },
      { ...bex, when: '1h', kind: 'text',
        runs: R("Toddler has decided the word for every animal is “dog”. Including the cat. Especially the cat."),
        sum: "Replies are other first-word stories. The cat is not consulted.",
        thread: [
          { who: "Leticia Gonzales", when: '40m', best: true, text: "Mine called every vehicle a bus for about six months. Including a boat." },
          { who: "Omar Saleh", when: '52m', text: "The cat knows. The cat is keeping a list." }
        ],
        reacts: [["🥹",41],["👏",6]] },
      { ...gus, when: '2h', kind: 'photo', ratio: '4 / 3', shots: [U(PIC.bench, 800)], alt: "Three oversized courgettes lying on a wooden potting bench.",
        runs: R("Allotment update: the courgettes have won. I have given up trying to stay ahead of them."),
        sum: "Replies are recipes, mostly for courgettes, and a few people offering to take some.",
        thread: [
          { who: "Bex Halloran", when: '1h', best: true, text: "Grate them and freeze in portions. Future you will be grateful in January." },
          { who: "Kat Feld", when: '1h', text: "Leave some on the doorstep with a sign. They go by lunchtime round here." }
        ],
        reacts: [["🌊",9],["👏",12]] },
      { ...rosa, when: '3h', kind: 'text',
        runs: R("Ref crew called that game tight both ways. Nobody will talk about it because nobody lost on a bad call. #NBA"),
        sum: "Replies agree the officiating was consistent and argue about the last possession.",
        thread: [
          { who: "DeShawn Carter", when: '2h', best: true, text: "Consistent is all anyone wants. Tight or loose, just pick one and keep it." },
          { who: "Ruthie Dunlap", when: '2h', text: "The last possession was a foul in any other building. Still fine with it." }
        ],
        reacts: [["🫡",15],["🤔",4]] },
      { ...nnamdi, when: '4h', kind: 'text',
        runs: R("Field season is over. Forty-one days, three flat tyres, one very patient landowner and a spreadsheet I am scared to open."),
        sum: "Replies are congratulations and advice on opening the spreadsheet.",
        thread: [
          { who: "Tomasz Reid", when: '3h', best: true, text: "Open it tomorrow morning with coffee. Never at night." },
          { who: "Ines Whitlock", when: '3h', text: "The patient landowner deserves a named acknowledgement in the paper." }
        ],
        reacts: [["👏",27]] },
      { ...sela, when: '31m', kind: 'photo', ratio: '4 / 3',
        alt: 'A black wooden fisherman’s hut on flat shingle under a low grey sky, a lighthouse small in the distance.',
        shots: [U(PIC.hero[1], 900)], replies: '3',
        runs: R('First time out to the shingle. Nobody warned me how quiet it is once the wind drops. #dungeness'),
        sum: 'Replies suggest going at low tide and where to park.',
        thread: [
          { who: 'Wayne Tsai', when: '20m', best: true, text: 'Go an hour before low water and walk towards the old lighthouse. The shingle is firmer there.' },
          { who: 'Gus Hale', when: '25m', text: 'Park at the station end. The café by the railway is the only one open in winter.' }
        ],
        reacts: [['🌊', 5]] }
    ];

    const ana = { name: 'Ana Duarte', handle: '@ana.tidewrite.com', avatar: fa('@ana.tidewrite.com') };
    const callum = { name: 'Callum Price', handle: '@callum@footy.social', avatar: fa('@callum@footy.social') };
    const noor = { name: 'Noor Haddad', handle: '@noor.papersns.social', avatar: fa('@noor.papersns.social'), verified: true };
    const WAVE = (seed, n) => { let x = seed; return Array.from({ length: n }, () => { x = (x * 9301 + 49297) % 233280; return 0.18 + 0.82 * (x / 233280); }); };
    const NEWPOSTS = [
      { ...ana, when: '7m', kind: 'audio',
        runs: R('Dawn at the harbour wall. Oystercatchers, one outboard and the bell buoy, nobody talking.'),
        sum: 'Replies name the birds and two people ask where on the wall she was standing.',
        audio: { dur: '0:48', secs: 48, src: { opus: 'assets/audio/Harbour_dawn.webm' }, bars: [0.59,0.65,0.68,0.58,0.94,0.87,0.71,0.7,0.74,0.78,0.78,0.72,0.83,0.61,0.79,0.75,0.63,0.58,0.63,0.63,0.7,0.59,0.62,0.67,0.68,0.87,1,0.75,0.72,0.64,0.7,0.72,0.78,0.7,0.65,0.62,0.64,0.6,0.59,0.61,0.59,0.49].map(v => 0.18 + 0.82 * (v - 0.49) / 0.51), label: 'Voice note', transcript: 'No speech. Gulls and small birds, wind, waves on the shore and bells in the distance. ' },
        thread: [
          { who: 'Nnamdi Okafor', when: '3m', best: true, text: 'The two-note piping at the start is oystercatchers, and the higher one at 0:31 is a redshank.' },
          { who: 'Omar Saleh', when: '5m', text: 'This is the sound I want on a loop when I am stuck in an airport.' }
        ],
        reacts: [['🌊', 27], ['🥹', 9]] },
      { ...rosa, when: 'Live', kind: 'score',
        runs: R('Knicks have been down eleven twice and keep coming back. This fourth quarter is the game. #NBA'),
        sum: 'Replies are live reactions to the run and an argument about the timeout with five minutes left.',
        score: { event: 'nba', league: 'NBA', status: 'Live', clock: 'Q4 · 4:12', home: { name: 'Celtics', short: 'BOS', score: 88, color: '#007a33' }, away: { name: 'Knicks', short: 'NYK', score: 91, color: '#f58426' },
          lines: [['Brunson', '31 pts'], ['Tatum', '27 pts']], updated: 'Updated 20 seconds ago' },
        thread: [
          { who: 'DeShawn Carter', when: '1m', text: 'That timeout killed the Celtics run. You do not stop a team when they are cold.' },
          { who: 'Kenji Alvarez', when: '2m', best: true, text: 'Brunson has scored or assisted on fourteen of the last sixteen points.' }
        ],
        reacts: [['🔥', 44], ['🫡', 6]] },
      { ...kenji, when: '28m', kind: 'thread',
        runs: R('Things I learned truing my own bike wheel for the first time, in order of how much they would have saved me.'),
        parts: [
          'Loosen before you tighten. If the rim pulls left, ease the left-side spoke first, a quarter turn at a time.',
          'Mark the spoke you started on with tape. You will lose your place, and you will lose it twice.',
          'Squeeze pairs of spokes after every pass. They settle, and the wheel you trued becomes the wheel you have to true again.',
          'Stop at "good enough to ride". The last millimetre took an hour and I could not feel it on the road.'
        ],
        sum: 'Replies add their own first-wheel lessons and one person recommends a cheap truing stand.',
        thread: [
          { who: 'Theo Ruiz', when: '12m', best: true, text: 'Number four is the one nobody tells you. A wheel that is true on the stand and untrue after a ride is just unsettled spokes.' },
          { who: 'Gus Pyle', when: '20m', text: 'I zip-tie a pencil to the frame as a gauge. Free and slightly embarrassing.' }
        ],
        reacts: [['👏', 23], ['🫡', 8]] },
      { ...bex, when: '52m', kind: 'audio',
        runs: R('Recorded the bedtime negotiation so I could hear it back. I lost, and I sound like I knew I would.'),
        sum: 'Replies are other parents sharing their own losing positions.',
        audio: { dur: '0:24', secs: 24, bars: WAVE(37, 42), label: 'Voice note', transcript: '“One more story.” “We said two.” “Two is one more than one.” “That is not how it works.” “It is tonight.” “...Fine. A short one.”' },
        thread: [
          { who: 'Kat Feld', when: '30m', best: true, text: '“Two is one more than one” should be framed. That child is going to be a lawyer.' },
          { who: 'Leticia Gonzales', when: '44m', text: 'The pause before “fine” is the whole recording.' }
        ],
        reacts: [['🥹', 39], ['👏', 4]] },
      { ...callum, when: 'Live', kind: 'score',
        runs: R('Two up away from home and still sitting this deep. I cannot watch the last twenty minutes. #PremierLeague'),
        sum: 'Replies are fans of both sides refusing to watch and watching anyway.',
        score: { event: 'epl', league: 'Premier League', status: 'Live', clock: "71'", home: { name: 'Brighton', short: 'BHA', score: 1, color: '#0057b8' }, away: { name: 'Arsenal', short: 'ARS', score: 3, color: '#db0007' },
          lines: [['Saka', "23'"], ['Rutter', "58'"], ['Ødegaard', "34'"], ['Havertz', "66'"]], updated: 'Updated 1 minute ago' },
        thread: [
          { who: 'Tunde Bakare', when: '2m', best: true, text: 'Brighton have had 64% of the ball and two shots on target. Possession is not the stat tonight.' },
          { who: 'Aoife Brennan', when: '4m', text: 'Sitting deep at 3–1 is fine. Sitting deep at 2–1 was the bit that made me leave the room.' }
        ],
        reacts: [['🔥', 31], ['🤔', 5]] },
      { ...noor, when: '1h', kind: 'thread',
        runs: R('How to read a tide table without the app, for anyone walking the causeway this weekend.'),
        parts: [
          'Find your port, then the date. You get two highs and two lows, each with a time and a height in metres.',
          'Times are in GMT unless the page says otherwise. Add an hour in summer. This is the mistake that strands people.',
          'The causeway is safe roughly two hours either side of low water. Leave before the window closes, not when it does.'
        ],
        sum: 'Replies thank her, and two locals add the safe-crossing times posted at the car park.',
        thread: [
          { who: 'Kent Shoreline', when: '40m', best: true, text: 'The car park board is updated daily and takes weather into account. Trust it over any table.' },
          { who: 'Sela Hartono', when: '52m', text: 'Number two caught me out last year. I was the one on the island waiting for the tide.' }
        ],
        reacts: [['🫡', 21], ['👏', 12]] }
    ];
    const following = [
      { ...ruthie, when: '6h', kind: 'text', replies: '21',
        runs: R('The heel turn worked because they let the crowd boo for a full thirty seconds before anyone said a word. Silence is the whole craft. #WWE'),
        sum: 'Replies agree about the pause and argue about whether the follow-up promo undid it.',
        thread: [
          { who: 'DeShawn Carter', when: '2h', text: 'Thirty seconds of nothing and the building did the writing for them.' },
          { who: 'Gus Pyle', when: '5h', best: true, text: 'Then the promo explained the turn out loud for four minutes and spent most of what the pause earned.' }
        ],
        reacts: [['🔥', 29], ['🫡', 6]] },
      { ...omar, when: '16m', kind: 'text', replies: '6',
        runs: R('Overnight train, second class, shared the compartment with a man who brought his own kettle. Best sleep of the trip.'),
        sum: 'Replies are other night-train stories and two practical questions about booking the berth.',
        thread: [
          { who: 'Jules Mbeki', when: '4m', text: 'The kettle men are the reason to travel second class. Nobody in first will make you tea.' },
          { who: 'Rosa Beltrán', when: '12m', best: true, text: 'Book the lower berth and the compartment at the far end. Same price, half the corridor noise.' }
        ],
        reacts: [['🌊', 11], ['🥹', 3]] },
      { ...jules, when: '1h', kind: 'text', replies: '8',
        runs: R('Original pressing in a charity shop for two pounds. Sleeve destroyed, record perfect.'),
        sum: 'Replies ask which pressing and swap charity-shop finds. One warns about the reissue mastering.',
        thread: [
          { who: 'Kat Feld', when: '20m', best: true, text: 'If it is the first pressing the run-out groove is hand etched. Worth checking before you play it again.' },
          { who: 'Theo Ruiz', when: '50m', text: 'Two pounds. I have paid forty for the reissue and it sounds thinner.' }
        ],
        reacts: [['👏', 17], ['🔥', 4]] },
      { ...rosa, when: '3h', kind: 'quote', replies: '4',
        runs: R('Quoting this because the bench point applies to both games today.'),
        sum: 'Replies extend the argument to squad depth and one asks for the minutes breakdown.',
        thread: [
          { who: 'DeShawn Carter', when: '1h', text: 'Depth wins September in both sports. It just takes longer to show up in football.' },
          { who: 'Ruthie Dunlap', when: '2h', text: 'Do you have the minutes split anywhere? The eye test says nine players, not twelve.' }
        ],
        quote: { name: 'DeShawn Carter', handle: '@deshawn.bsky.social', when: '4h', avatar: fa('@deshawn.bsky.social'),
          text: 'Every team that looked good today had a bench that could hold a lead for six minutes. That is the whole first week.' },
        reacts: [['🤔', 9]] },
      { ...nnamdi, when: '5h', kind: 'text', replies: '12',
        runs: R('Statistically significant and large enough to matter are unrelated claims. Press releases only ever report the first one.'),
        sum: 'Replies mostly agree and add examples; one pushes back that effect sizes are meaningless without the variance.',
        thread: [
          { who: 'Tomasz Reid', when: '2h', best: true, text: 'Effect size without the spread is its own kind of misleading. Report both or neither.' },
          { who: 'Ines Whitlock', when: '4h', text: 'Every health story I have read this year fails this test in the first paragraph.' }
        ],
        reacts: [['🫡', 21], ['👏', 6]] },
      { ...leti, when: '2m', kind: 'emoji', big: '🌊🫧🧂', reacts: [['🌊', 8], ['🫡', 2]],
        sum: 'Nobody asks what it means. Two people reply in kind.',
        thread: [
          { who: 'Mara Okonjo', when: '1m', text: 'Correct.' },
          { who: 'Michael O’Neal', when: '20m', text: 'This is the most accurate post about that beach anyone has managed.' }
        ] },
      { ...ines, when: '26m', kind: 'quote', replies: '1',
        runs: R('Reposting because the tide table in the replies is better than the article.'),
        sum: 'One reply, agreeing, and slightly resigned about it.',
        thread: [
          { who: 'Wayne Tsai', when: '20m', text: 'The replies are usually better than the article. I have made peace with it.' }
        ],
        quote: { name: 'Wayne Tsai', handle: '@waynetsai@thelongshore.org', when: '1h', avatar: fa('@waynetsai@thelongshore.org'), img: U(PIC.hero[1], 300),
          text: 'The tide charts said 5:40. The water was halfway up the shingle at 5:15.' },
        reacts: [['🤔', 4]] },
      { ...mike, when: '58m', kind: 'gif', ratio: '16 / 9', glabel: 'shingle · 2s loop', replies: '7',
        alt: 'Two seconds of surf running up shingle and sliding back, on a loop.',
        gif: MEDIA.gifWave,
        runs: R('Six seconds of the tide, over and over, all afternoon.'),
        sum: 'Replies are appreciative and slightly hypnotised; one explains why the loop is seamless.',
        thread: [
          { who: 'Priya Raman', when: '30m', text: 'I have watched this for a genuinely unreasonable amount of time.' },
          { who: 'Theo Ruiz', when: '2h', best: true, text: 'The loop works because the wave resets on the same frame. That is much harder than it looks.' }
        ],
        reacts: [['🥹', 18], ['👏', 3]] },
      { ...theo, when: '2h', kind: 'embed', replies: '11',
        runs: R('Full build, forty minutes, mostly quiet.'),
        sum: 'Replies are about the slab and the joinery. One asks for the vice, one questions the leg mortises.',
        thread: [
          { who: 'Michael O’Neal', when: '30m', text: 'Where did the slab come from? Everything local here is either green or priced like furniture.',
            child: { who: 'Theo Ruiz', text: 'Storm oak from a yard two towns over, air dried three years. That is why it took me this long.' } },
          { who: 'Priya Raman', when: '2h', best: true, text: 'Draw-bore the leg mortises if you have not. A bench this heavy will rack at the joint before the top ever moves.' },
          { who: 'Mara Okonjo', when: '6h', text: 'Which vice is that? Mine has needed adjusting since the day I fitted it.' }
        ],
        embed: { platform: 'youtube', host: 'youtube.com', title: 'Rebuilding a workshop bench from one slab', sub: 'theo.builds · 41.2K subscribers', dur: '38:14',
          thumb: U(PIC.bench, 700), src: 'https://www.youtube-nocookie.com/embed/YE7VzlLtp-4' },
        reacts: [['🔥', 22]] },
      { ...priya, when: '3h', kind: 'embed', replies: '7',
        runs: R('Still the best short answer to the expired-stock question.'),
        sum: 'Replies mostly agree and add their own storage rules; one disputes that age is irrelevant.',
        thread: [
          { who: 'Ines Whitlock', when: '45m', text: 'Ask where it slept. I am putting that on the fridge.' },
          { who: 'Wayne Tsai', when: '3h', text: 'Age still matters past about fifteen years, cold-stored or not. The base fogs regardless.' }
        ],
        embed: { platform: 'mastodon', host: 'photog.social', name: 'Della Nwankwo', handle: '@della@photog.social', when: '4d', avatar: fa('@della@photog.social'),
          text: 'Expired film is not one thing. Cold-stored stock from 2011 behaves; a roll that sat in a car for one summer does not. Ask where it slept, not how old it is.',
          img: U(PIC.darkroom2, 600), counts: [['like', 88], ['boost', 34], ['reply', 9]] },
        reacts: [['🫡', 14], ['👏', 5]] },
      { ...wayne, when: '5h', kind: 'embed', replies: '3',
        runs: R('The council commissioned this in 2019 and quietly took it off their site.'),
        sum: 'Replies are about why it was pulled. One has the original brief; another values it as the last footage of the slipway.',
        thread: [
          { who: 'Dana Ferreira', when: '1h', best: true, text: 'It was commissioned as consultation material and pulled when the consultation closed. Dull reason, but that is the reason.' },
          { who: 'Sam Idris', when: '4h', text: 'It is the only footage of the old slipway before they took it out.' }
        ],
        embed: { platform: 'vimeo', host: 'vimeo.com', title: 'Foreshore: a study of the harbour edge', sub: 'Harbour Review · 11 min', dur: '11:04',
          thumb: U(PIC.longer[0], 700), src: 'https://player.vimeo.com/video/76979871' },
        reacts: [['🤔', 8]] },
      { ...wayne, when: '4h', kind: 'article', kicker: 'Long read', replies: '8',
        runs: R('Ines wrote the piece I keep trying to write.'),
        sum: 'Replies compare rented-flat setups, and there is a short argument about whether tray processing in a bathroom is worth the trouble.',
        thread: [
          { who: 'Theo Ruiz', when: '1h', best: true, text: 'Build the trays a lid. Ten minutes of work and you can leave chemistry mixed overnight, which removes the worst part of the teardown.' },
          { who: 'Della Nwankwo', when: '3h', text: 'Send it to a lab and keep printing at home. Tray developing in a bathroom is the part I gave up and never missed.' }
        ],
        article: { kicker: 'Darkroom', title: 'A darkroom in a rented flat, five years in', byline: 'Ines Whitlock', read: '9 min read', img: U(PIC.darkroom, 900),
          pub: 'Grain & Fixer', host: 'grainandfixer.standard.site', art: 2 },
        creator: [{ name: 'Ines Whitlock', handle: '@ines@photog.social', avatar: fa('@ines@photog.social'), domain: 'ineswhitlock.com', verified: true, following: true }],
        reacts: [['👏', 26], ['🌊', 4]] },
      { ...priya, when: '6h', kind: 'code', replies: '5',
        runs: R('The contact-sheet script, for whoever asked.'),
        sum: 'Replies are patches and one question about square negatives.',
        thread: [
          { who: 'Theo Ruiz', when: '40m', best: true, text: 'Sort the glob before you tile it, otherwise the sheet order changes every run and you cannot match it to the negatives.' },
          { who: 'Mara Okonjo', when: '2h', text: 'Does this handle 6x6? All my rolls are square and every tool assumes 35mm.' }
        ],
        code: { file: 'contact_sheet.py', lang: 'Python', repo: 'priya/darkroom-tools',
          lines: [['import glob', 'k'], ['from PIL import Image', 'k'], ['', 'p'], ['def sheet(src, cols=5):', 'f'], ['    rolls = glob.glob(src + "/*.tif")', 's'], ['    # expired stock scans dark', 'c'], ['    return tile(rolls, cols)', 'p']] },
        reacts: [['🫡', 9]] },
      { ...leti, when: '9h', kind: 'text', replies: '3',
        runs: R('Splits fell apart after 30k and I stopped caring about them, which is probably the whole lesson.'),
        sum: 'Replies are congratulations, plus a short exchange about training plans.',
        thread: [
          { who: 'Priya Raman', when: '22m', text: 'The 30k wall is real and everyone pretends it is a training problem.' },
          { who: 'Michael O’Neal', when: '40m', text: 'Which plan did you follow? I have started three and finished none.',
            child: { who: 'Leticia Gonzales', text: 'Eighteen weeks, four runs a week, and I skipped about a third of them.' } }
        ],
        reacts: [['👏', 41], ['🥹', 6]] },
      { ...wayne, when: '7h', kind: 'text',
        runs: R("Council minutes are up. The seawall item was moved to the end of the agenda again, which is its own kind of answer."),
        sum: "Replies read the minutes so others do not have to.",
        thread: [
          { who: "Ines Whitlock", when: '6h', best: true, text: "Third meeting in a row. Someone is hoping people leave early." },
          { who: "Sam Idris", when: '6h', text: "Item 14 references an appendix that is not attached. I have asked for it." }
        ],
        reacts: [["🤔",14],["🫡",3]] },
      { ...priya, when: '8h', kind: 'text',
        runs: R("Cleared the drying line for the first time in a month. The flat smells less like fixer. Slightly."),
        sum: "Replies are about ventilation and one about the smell never fully leaving.",
        thread: [
          { who: "Theo Ruiz", when: '7h', best: true, text: "It never fully leaves. It just becomes the smell of home." },
          { who: "Ines Whitlock", when: '7h', text: "Window fan on extract, not intake. Made a big difference for me." }
        ],
        reacts: [["🥹",19]] },
      { ...kenji, when: '9h', kind: 'text',
        runs: R("Cycled the coast road in a headwind the whole way out and the wind dropped completely for the ride back. No lesson learned."),
        sum: "Replies are other headwind stories.",
        thread: [
          { who: "Omar Saleh", when: '8h', best: true, text: "The wind always knows which way you are going." },
          { who: "Gus Pyle", when: '8h', text: "This is why I only ride loops." }
        ],
        reacts: [["🌊",8],["👏",5]] },
      { ...leti, when: '10h', kind: 'text',
        runs: R("Signed up for the spring half. Telling people here so I cannot quietly back out of it."),
        sum: "Replies are sign-ups and training plans.",
        thread: [
          { who: "Rosa Beltrán", when: '9h', best: true, text: "Signed up too. Accountability buddy?" },
          { who: "Michael O’Neal", when: '9h', text: "Consider yourself publicly committed." }
        ],
        reacts: [["👏",33],["🔥",4]] },
      { ...mike, when: '11h', kind: 'photo', ratio: '4 / 3', shots: [U(PIC.dog, 800)], alt: "A small brown dog sitting beside an open kitchen drawer, looking pleased.",
        runs: R("Maddie has learned to open the treat drawer. We are now negotiating from a position of weakness."),
        sum: "Replies are other dogs who learned things they should not have.",
        thread: [
          { who: "Bex Halloran", when: '10h', best: true, text: "Child locks. On the drawer. Ask me how I know." },
          { who: "Leticia Gonzales", when: '10h', text: "She has earned it honestly. Leave the drawer." }
        ],
        reacts: [["🥹",46],["👏",8]] },
      { ...ines, when: '12h', kind: 'photo', ratio: '4 / 3', shots: [U(PIC.proofs, 800)], alt: "Six small darkroom prints laid in a row on a drying rack.",
        runs: R("Printed the same negative six times tonight and the fifth one is the one. The sixth was just to prove it."),
        sum: "Replies are about knowing when to stop.",
        thread: [
          { who: "Priya Raman", when: '11h', best: true, text: "Always one more to prove it. Always." },
          { who: "Della Nwankwo", when: '11h', text: "Keep the other five. Future you will want to see the path." }
        ],
        reacts: [["👏",22]] },
      { ...jules, when: '13h', kind: 'text',
        runs: R("Rewired the tape deck and it plays. Both channels. At the right speed. Staying up to celebrate."),
        sum: "Replies ask which deck and share repair wins.",
        thread: [
          { who: "Kat Feld", when: '12h', best: true, text: "Which model? The belts on the old Nakamichis are a nightmare." },
          { who: "Theo Ruiz", when: '12h', text: "Both channels on the first attempt is rare. Well done." }
        ],
        reacts: [["🔥",17],["👏",6]] },
      { ...deshawn, when: '14h', kind: 'text',
        runs: R("Coached the under-12s through their first loss today. They took it better than the parents did."),
        sum: "Replies are coaches sharing how they handle the first loss.",
        thread: [
          { who: "Rosa Beltrán", when: '13h', best: true, text: "Kids forget by dinner. Parents bring it up at the next training." },
          { who: "Ruthie Dunlap", when: '13h', text: "Orange slices fix most things at that age." }
        ],
        reacts: [["🫡",24],["🥹",7]] },
      { ...omar, when: '15h', kind: 'text',
        runs: R("Two hour layover turned into nine. Found the one quiet corner of the terminal and I am not telling anyone where it is."),
        sum: "Replies ask for the corner anyway.",
        thread: [
          { who: "Jules Mbeki", when: '14h', best: true, text: "Upstairs, past the chapel? Everyone who knows goes there." },
          { who: "Kenji Alvarez", when: '14h', text: "Nine hours is long enough to leave the airport. Did you?" }
        ],
        reacts: [["🥹",9],["🤔",3]] },
      { ...kat, when: '16h', kind: 'text',
        runs: R("Found my grandmother’s recipe card for the fruit cake. The last line just says “until it is right”."),
        sum: "Replies are other family recipes with instructions like this.",
        thread: [
          { who: "Bex Halloran", when: '15h', best: true, text: "Mine says “enough flour”. Enough for who?" },
          { who: "Priya Raman", when: '15h', text: "That is the best cooking instruction ever written." }
        ],
        reacts: [["🥹",38],["👏",5]] },
      { ...theo, when: '18h', kind: 'photo', ratio: '4 / 3', shots: [U(PIC.bench, 800)], alt: "A long wooden bench, freshly sanded, in a garage workshop.",
        runs: R("The bench is sanded. Oil tomorrow. It already looks like it has been here for thirty years."),
        sum: "Replies ask about the oil and the timber.",
        thread: [
          { who: "Gus Pyle", when: '17h', best: true, text: "Hardwax oil or straight linseed? Linseed takes a week to cure in this weather." },
          { who: "Mike O’Neal", when: '17h', text: "Thirty years is the goal with a bench. Looks right." }
        ],
        reacts: [["👏",21]] },
      { ...nnamdi, when: '20h', kind: 'text',
        runs: R("Reviewer two asked for a figure that is already in the paper. Figure 3. It has always been figure 3."),
        sum: "Replies are other reviewer-two stories.",
        thread: [
          { who: "Tomasz Reid", when: '19h', best: true, text: "Reply politely, point to figure 3, and enlarge it slightly." },
          { who: "Ines Whitlock", when: '19h', text: "Reviewer two read the abstract and the references. Nothing in between." }
        ],
        reacts: [["🫡",30],["🤔",6]] },
      { ...hana, when: '22h', kind: 'text',
        runs: R("Finished the manga after two years of reading one volume a month. Sitting with the last page for a bit."),
        sum: "Replies are quiet. A few people share their own last-page moments.",
        thread: [
          { who: "Kenji Alvarez", when: '21h', best: true, text: "Two years of it. That ending lands harder when you took your time." },
          { who: "Sela Hartono", when: '21h', text: "Starting it next week because of this post." }
        ],
        reacts: [["🥹",26]] },
      { ...bex, when: 'Yesterday', kind: 'text',
        runs: R("School run in the rain, forgot the umbrella, child in wellies was delighted. I was not."),
        sum: "Replies are solidarity from other soaked parents.",
        thread: [
          { who: "Kat Feld", when: '20h', best: true, text: "The wellies were the right call. Just not for you." },
          { who: "Leticia Gonzales", when: '22h', text: "Keep a spare umbrella in the pram. Learned this in March." }
        ],
        reacts: [["🌊",12],["🥹",4]] },
      { ...sela, when: 'Yesterday', kind: 'text',
        runs: R("Second trip to the shingle. Found the café by the railway. Everyone was right."),
        sum: "Replies are more recommendations for next time.",
        thread: [
          { who: "Wayne Tsai", when: '21h', best: true, text: "Next time try the path past the old lighthouse at sunrise." },
          { who: "Mara Okonjo", when: '22h', text: "Told you. Try the bacon roll." }
        ],
        reacts: [["🌊",7]] },
      { ...gus, when: 'Yesterday', kind: 'text',
        runs: R("Unpopular opinion: the lower league game on a wet Tuesday is better football than anything on the telly this week."),
        sum: "Replies agree, mostly from people who were also there.",
        thread: [
          { who: "DeShawn Carter", when: '23h', best: true, text: "Mud and nobody performing for the cameras. Agreed." },
          { who: "Rosa Beltrán", when: '1d', text: "Wet Tuesday games are why I still buy a season ticket." }
        ],
        reacts: [["🔥",19],["🫡",5]] },
      { ...ruthie, when: '2d', kind: 'text',
        runs: R("Local show in the church hall had a better crowd than half the televised cards this month. Forty people, all of them loud."),
        sum: "Replies are about small shows and the people who run them.",
        thread: [
          { who: "Gus Pyle", when: '1d', best: true, text: "The small shows are where the actual craft is. Nobody is protected by editing." },
          { who: "DeShawn Carter", when: '1d', text: "Forty loud people beats four thousand quiet ones." }
        ],
        reacts: [["🔥",22],["👏",9]] }
    ];

    const own = [
      { ...mara, when: 'Tue', kind: 'photo', ratio: '4 / 5', replies: '3',
        alt: 'A wide shingle beach under flat grey cloud, the old lighthouse small on the horizon.',
        shots: [U(PIC.banner, 900)],
        runs: R('Four rolls back from the lab and one frame worth the trip. The usual ratio.'),
        sum: 'Replies are about the light and which stock. One asks where to park.',
        thread: [
          { who: 'Tomasz Reid', when: '26m', best: true, text: 'That is about twenty minutes after the tables would have sent you home.' },
          { who: 'Ines Whitlock', when: '1h', text: 'Which stock? The greys are doing something I cannot get out of fresh film.' },
          { who: 'Sam Idris', when: '4h', text: 'Where do you leave the car for this? Last time I walked forty minutes each way.' }
        ],
        reacts: [['🌊', 34], ['👏', 9]] },
      { ...mara, when: 'Tue', kind: 'carousel', ratio: '4 / 3', replies: '6',
        alt: 'The same lighthouse in three lights: mid-morning, late afternoon and dusk.',
        shots: [U(PIC.hero[0], 800), U(PIC.hero[2], 800), U(PIC.pinned[1], 800)],
        runs: R('Same lighthouse, three hours apart. #dungeness'),
        sum: 'Replies pick a favourite of the three and disagree about which hour was best.',
        thread: [
          { who: 'Priya Raman', when: '1h', text: 'The middle one. The flat light is doing more than the golden hour is.' },
          { who: 'Michael O’Neal', when: '3h', text: 'Three hours apart and the third looks like a different county.' }
        ],
        reacts: [['🌊', 17]] },
      { ...mara, when: 'Mon', kind: 'text', replies: '12',
        runs: R('Went out at 5:40 for the tide and stayed until the light gave up. Nothing to show for it, which is also a result.'),
        sum: 'Replies are consoling and practical: two on the tide offset, one on going back at the same hour tomorrow.',
        thread: [
          { who: 'Tomasz Reid', when: '30m', best: true, text: '5:40 is the harbour gauge. Where you were standing runs about twenty minutes behind it, so you arrived late without knowing.' },
          { who: 'Leticia Gonzales', when: '2h', text: 'A blank roll is still a morning at the beach. I am choosing to see it that way.' },
          { who: 'Ines Whitlock', when: '5h', text: 'Go back tomorrow at the same time. The light repeats more than people think.' }
        ],
        reacts: [['🥹', 8], ['🤔', 2]] },
      { ...mara, when: 'Sun', kind: 'video', dur: '0:49', vlabel: 'video · 16:9', replies: '4',
        alt: 'The old lighthouse in high wind, grass flattening in the foreground, sound unedited.',
        video: MEDIA.nightLight, vposter: U(PIC.hero[0], 900),
        runs: R('Wind at the old light, unedited.'),
        sum: 'Replies are about the wind noise and whether to keep it. Everyone says keep it.',
        thread: [
          { who: 'Theo Ruiz', when: '1h', text: 'Do not clean this up. The wind is the whole recording.' },
          { who: 'Priya Raman', when: '4h', text: 'You can hear the shingle moving under it, which I have never heard on video before.' }
        ],
        reacts: [['🌊', 21], ['🔥', 3]] },
      { ...mara, when: 'Sat', kind: 'poll', replies: '31',
        runs: R('Book sequencing: chronological or by light?'),
        sum: 'By light is winning. Two replies argue chronological is only honest if the work itself changed.',
        thread: [
          { who: 'Wayne Tsai', when: '1h', best: true, text: 'By light, unless the work changed. Chronological is only interesting when it shows you learning something.' },
          { who: 'Della Nwankwo', when: '3h', text: 'Chronological. Sequencing by light is how you end up with a book that looks like a mood board.' },
          { who: 'Ines Whitlock', when: '6h', text: 'Let the printer decide and then overrule them once.' }
        ],
        poll: { opts: [['Chronological', 38], ['By light', 51], ['Let the printer decide', 11]], total: 486, left: 'Closed' },
        reacts: [['🤔', 12]] },
      { ...mara, when: 'Fri', kind: 'gif', ratio: '1 / 1', glabel: 'old light · 3s loop', replies: '2',
        alt: 'The lighthouse beam sweeping past the camera, sped up, three seconds on a loop.',
        gif: MEDIA.gifLight,
        runs: R('The beam, on loop. Sped up so it looks productive.'),
        sum: 'Two replies, both about the loop.',
        thread: [
          { who: 'Michael O’Neal', when: '2h', text: 'The speed makes it look like the light is impatient.' },
          { who: 'Leticia Gonzales', when: '5h', text: 'Productive is a strong word for either of us.' }
        ],
        reacts: [['👏', 15]] },
      { ...mara, when: 'Thu', kind: 'emoji', big: '🕯️🖤', reacts: [['🥹', 27]],
        sum: 'One reply. Nobody asks.',
        thread: [{ who: 'Priya Raman', when: '1h', text: 'Thinking of you this week.' }] },
      { ...mara, when: 'Thu', kind: 'embed', replies: '2',
        runs: R('The scanning record, in full. Four hours of it, most nights.'),
        sum: 'Replies are about the record and about scanning routines.',
        thread: [
          { who: 'Wayne Tsai', when: '2h', text: 'This is the record I put on when I do not want to make a decision about anything.' },
          { who: 'Ines Whitlock', when: '6h', text: 'Four hours a night explains the state of your contact sheets, honestly.' }
        ],
        embed: { platform: 'applemusic', host: 'music.apple.com', title: 'Low Water', sub: 'Ana Roux · 2024 · 9 tracks', dur: '41:18', date: 'Nov 8, 2024', explicit: false,
          art: U(PIC.pinned[1], 240), src: 'https://embed.music.apple.com/us/album/1440857781' },
        reacts: [['🌊', 12]] },
      { ...mara, when: 'Wed', kind: 'embed', replies: '1',
        runs: R('Six seconds of the beam, posted where it belongs.'),
        sum: 'One reply, about the platform rather than the clip.',
        thread: [
          { who: 'Theo Ruiz', when: '3h', text: 'Good to see this somewhere that will not re-encode it into mush.' }
        ],
        embed: { platform: 'loops', host: 'loops.video', title: 'Old light, six seconds', sub: '@mara · 1.1K plays', dur: '0:06',
          ratio: '9 / 16', thumb: U(PIC.hero[2], 600), href: 'https://loops.video' },
        reacts: [['👏', 9]] },
      { ...mara, when: 'Wed', kind: 'link', replies: '5',
        runs: R('Prints are up. Small run, expired stock only.'),
        sum: 'Replies are congratulations and two practical questions about editions and shipping.',
        thread: [
          { who: 'Leticia Gonzales', when: '1h', best: true, text: 'Say the edition size in the listing, not just the description. People miss it and then ask.' },
          { who: 'Priya Raman', when: '3h', text: 'Are these the ones from the wall? I want the third from the left.' },
          { who: 'Della Nwankwo', when: '8h', text: 'Do you ship outside the UK? Postage on prints is usually the dealbreaker.' }
        ],
        link: { domain: 'shop.maraokonjo.com', title: 'Dungeness, 2019–2026: a small print run', desc: 'Twelve frames, hand-printed, numbered to forty.', img: U(PIC.pinned[2], 700) },
        creator: [{ name: 'Mara Okonjo', handle: '@mara.paper.social', avatar: fa('@mara.paper.social'), domain: 'shop.maraokonjo.com', verified: false }],
        reacts: [['🌊', 44], ['🔥', 6]] }
    ];

    [[1, 0], [3, 1], [5, 2], [7, 3], [9, 4], [11, 5]].forEach(([at, k]) => following.splice(at, 0, NEWPOSTS[k]));
    const homeBase = home.length;
    const mk = (name, handle) => ({ name, handle, avatar: fa(handle) });
    const tunde = mk('Tunde Bakare', '@tunde.bsky.social'), aoife = mk('Aoife Brennan', '@aoife@pitch.social');
    const marco = mk('Marco Lenz', '@marcolenz.bsky.social'), yui = mk('Yui Tanabe', '@yui@anime.moe');
    const tomasz = mk('Tomasz Reid', '@tomaszreid.bsky.social'), dana = mk('Dana Ferreira', '@dana@writing.exposed');
    const della = mk('Della Nwankwo', '@della@photog.social'), sam = mk('Sam Idris', '@sam.harbourreview.org');
    const kshore = mk('Kent Shoreline', '@kentshoreline.org'), hreview = mk('Harbour Review', '@harbourreview.org');
    // compact topic posts: [author, when, text, replyWho, replyText, emoji, count]
    const TOPICAL = {
      'Sport': [
        [deshawn, '9m', "Two-minute drill in week one and the quarterback still looked at the sideline before every snap. Trust takes longer than a preseason.", 'Rosa Beltrán', "It takes a full season. The good ones stop looking around October.", '🤔', 14],
        [rosa, '22m', "The box score says we lost the rebounding battle by four. Three of those came in garbage time with the bench on.", 'Kenji Alvarez', "Garbage-time rebounds should be printed in a lighter font.", '👏', 19],
        [ruthie, '41m', "Women's final drew more than the men's semi in our city. Put it on a proper channel next year and see what happens.", 'Aoife Brennan', "Same thing happened here. Nobody at the broadcaster will say it out loud.", '🔥', 33],
        [kenji, '1h', "I watched all four quarters of a game I knew the result of. This is a hobby now, not a habit.", 'Gus Pyle', "Knowing the result is the only way I can watch my team without shouting.", '🥹', 8],
        [tunde, '1h', "Sunday league: we kicked off with nine and finished with eleven. The two late arrivals scored both goals.", 'DeShawn Carter', "Late arrivals always play like they owe the team something. Because they do.", '👏', 26],
        [aoife, '2h', "Camogie final at the weekend. The crowd was small and knew every player by first name, which is the best kind of crowd.", 'Ruthie Dunlap', "The small crowds are louder per head. I will die on this.", '🔥', 17],
        [deshawn, '2h', "Coaching note for anyone with under-twelves: stop running laps as punishment. They learn to hate running, not to stop fouling.", 'Bex Halloran', "My daughter's coach does this and she now walks every drill. Sending him this.", '🫡', 41],
        [gus, '3h', "Took my nephew to his first match. He spent the second half watching a seagull on the roof of the stand. Correct choice.", 'Kenji Alvarez', "The seagull had better movement than our midfield.", '🥹', 22],
        [rosa, '3h', "Every broadcast now shows a win probability line. It has never once made a game more interesting to watch.", 'Tunde Bakare', "It made one game interesting: the one where it said 98% and they lost.", '🤔', 12],
        [ruthie, '4h', "Short track qualifying was rained off, so the grid is set by points. Somebody is going to be very annoyed on the back row.", 'Rosa Beltrán', "Rain should set the grid more often. Chaos is good for attendance.", '🔥', 9],
        [tunde, '4h', "Five-a-side rule proposal: whoever brings the ball picks the teams. It is already the rule, we just pretend it is not.", 'Gus Pyle', "Bring two balls and you get to be captain and referee.", '👏', 15],
        [kenji, '5h', "Fantasy league update: I am last, and I have been last since the second week. I have made peace with it.", 'DeShawn Carter', "Last place gets the most honest analysis. Nobody listens to the leader.", '🥹', 7],
        [aoife, '5h', "Refs at the rugby were mic'd up and it was the best part of the broadcast. Explain the decision and people accept it.", 'Nnamdi Eze', "Same principle as showing your working. The answer is less important than how you got there.", '🫡', 28],
        [deshawn, '6h', "The rookie corner got beat twice deep and still finished with the interception. Short memory is a skill you can coach.", 'Rosa Beltrán', "Short memory and long film sessions. Both matter.", '👏', 18],
        [rosa, '7h', "Hot take that should not be hot: the three-point line is fine where it is. Coaches adjusted. Fans are still catching up.", 'Kenji Alvarez', "Coaches adjusted in 2016. Some fans are still in 2009.", '🤔', 24],
        [gus, '8h', "Joined a walking football team. It is still football. The arguments about offside are exactly the same.", 'Tunde Bakare', "Walking football is where the real tactical minds retire to.", '🥹', 31],
        [ruthie, '9h', "Tag team match went twenty minutes with no finisher and the building never went quiet. That is how you build a card.", 'DeShawn Carter', "The opener sets the tone. They got it right.", '🔥', 20],
        [tunde, '10h', "Our goalkeeper is fifty-one and still the best player on the pitch. He says it is because he never runs.", 'Aoife Brennan', "Every good amateur team has a keeper like this. It is the law.", '👏', 16],
        [aoife, '11h', "Cycled to the stadium for the first time. Parked in two minutes, left in two minutes, home before the traffic moved.", 'Omar Saleh', "Bike racks at stadiums are the best-kept secret in sport.", '🫡', 13],
        [kenji, '12h', "The official highlight package is nine minutes long and shows four goals. Give me the three minutes of the goals.", 'Rosa Beltrán', "The other six minutes are the sponsor's replays.", '🤔', 10],
        [deshawn, '14h', "Film session with the team tomorrow. I cut it to eleven minutes. Anything longer and nobody remembers the first clip.", 'Nnamdi Eze', "Eleven minutes is roughly the attention span of any adult audience. You are doing it right.", '👏', 11],
        [rosa, '16h', "Watched the whole draft lottery. Learned nothing. Would do it again.", 'Gus Pyle', "This is also how I feel about election nights.", '🥹', 6],
        [ruthie, '18h', "Women's league attendance up for the third year running and the stadium still only sells men's shirts at the kiosk.", 'Aoife Brennan', "Same at ours. The kiosk staff apologise every time.", '🔥', 38],
        [tunde, '20h', "Parks department finally relined the pitch. It is two yards narrower on one side. Nobody has said anything.", 'Gus Pyle', "Attack down the narrow side. Chaos favours the brave.", '🤔', 9]
      ],
      'Screens': [
        [hana, '7m', "The new season opens with four minutes of nobody speaking. Whoever signed off on that, thank you.", 'Yui Tanabe', "The storyboard artist posted about it. They fought for that silence.", '🥹', 27],
        [yui, '18m', "Rewatched the finale with the director's commentary. He spends ten minutes apologising for one shot of a door.", 'Hana Ito', "The door shot is fine. The door shot has always been fine.", '🤔', 14],
        [marco, '35m', "Every streaming service has a row called Because You Watched. None of them remember that I stopped halfway.", 'Kat Feld', "Mine keeps recommending the thing I turned off after six minutes.", '👏', 22],
        [kat, '1h', "The subtitle track on this film translates every swear word as \"darn\". It has completely changed the tone of the second act.", 'Jules Mbeki', "Darn is doing a lot of work in that interrogation scene.", '🥹', 45],
        [kenji, '1h', "Finished the RPG. Ninety-one hours. The credits were twelve minutes long and I watched all of them out of respect.", 'Marco Lenz', "The credits are the only part of a game that does not ask anything of you.", '🫡', 19],
        [jules, '2h', "The soundtrack for this series is better than the series. I have listened to it more times than I have watched it.", 'Hana Ito', "This happens every season with that composer.", '👏', 16],
        [marco, '2h', "Went to a repertory screening of a film I first saw on a laptop. It is a different film on a screen that size.", 'Priya Raman', "The grain alone changes it. Laptops smooth everything out.", '🥹', 21],
        [hana, '3h', "Episode six is the filler one and it is the best episode of the season. Filler is where the animators get to play.", 'Yui Tanabe', "The filler episodes are where the key animators sign their work.", '🔥', 34],
        [gus, '3h', "My partner and I have been watching the same series for two years because we only watch it together. We are on season two.", 'Bex Halloran', "This is the only way to make a show last. We are on season one of ours.", '🥹', 29],
        [yui, '4h', "The dub is good, actually. I know. I am as surprised as anyone.", 'Hana Ito', "The new voice director fixed the pacing. It shows.", '🤔', 12],
        [kat, '4h', "Watched a documentary about a bakery and now I want to quit my job. This happens every time.", 'Omar Saleh', "The bakery documentaries never show the four a.m. starts.", '👏', 17],
        [marco, '5h', "Unpopular opinion: a film does not need a post-credits scene. Let it end.", 'Kenji Alvarez', "I left before the credits and missed nothing. Nobody believes me.", '🔥', 23],
        [kenji, '5h', "Replaying the game on hard mode and remembering why I played it on normal the first time.", 'Theo Ruiz', "Hard mode is mostly a test of patience, not skill.", '🥹', 8],
        [jules, '6h', "Found a VHS of a TV film my dad was an extra in. He is on screen for two seconds and we rewound it nine times.", 'Gus Pyle', "Two seconds is enough. That is a family heirloom now.", '🥹', 52],
        [hana, '7h', "The background artist for this show paints every rain puddle with a reflection. Nobody asked for that. Everyone noticed.", 'Yui Tanabe', "Rain episodes from that studio are always the ones people screenshot.", '👏', 31],
        [yui, '8h', "Spent the evening watching a four-hour video essay about a game I have never played. It was worth it.", 'Kenji Alvarez', "The four-hour ones are always better than the forty-minute ones.", '🤔', 11],
        [kat, '9h', "The Harry Potter series casting news broke and my replies are two separate arguments again. I am muting the word for a week.", 'Hana Ito', "Muting is the only reasonable response to that news cycle.", '🫡', 26],
        [marco, '10h', "Local cinema is showing a season of films shot entirely on location. The first one was shot in my street.", 'Omar Saleh', "Did you recognise anyone in the background?", '🥹', 15],
        [gus, '11h', "Cooking competition show update: I now believe I can temper chocolate. I cannot temper chocolate.", 'Bex Halloran', "Nobody can. The show uses a marble slab and three assistants.", '🥹', 20],
        [jules, '12h', "Music documentary spent forty minutes on the band's breakup and six on the album. Wrong ratio.", 'Marco Lenz', "The breakup is always the part the producers can sell.", '🤔', 9],
        [hana, '14h', "Three episodes in and the opening theme is already stuck in my head. It is in a key I cannot hum.", 'Jules Mbeki', "It modulates up a tone in the chorus. That is why.", '👏', 18],
        [kenji, '16h', "Indie game with no tutorial and no map. I have been lost for six hours and I am having the best time.", 'Marco Lenz', "The lost hours are the game. The ending is a bonus.", '🔥', 14],
        [yui, '18h', "Seasonal lineup is out. Thirty-eight shows. I will watch four and finish two.", 'Hana Ito', "Four and two is ambitious. I respect it.", '🥹', 22],
        [kat, '20h', "Rewatched a sitcom from my childhood. The jokes hold up. The haircuts do not.", 'Gus Pyle', "The haircuts were never holding up. They were barely holding on.", '👏', 30]
      ],
      'Quiet Posters': [
        [theo, '12m', "Planed the edge of the new board until it caught the light the same way all along. Took an hour. Worth it.", 'Priya Raman', "That hour is the whole difference between a board and furniture.", '🫡', 11],
        [priya, '28m', "Kettle on, window open, first proof of the week drying on the line. Nothing else planned today.", 'Ines Whitlock', "The best days are the ones with one thing planned.", '🥹', 16],
        [ines, '44m', "Read a whole book on the bus this week. Nobody spoke to me. I recommend it.", 'Dana Ferreira', "Which book? I need a bus book.", '👏', 9],
        [bex, '1h', "She put her socks on by herself for the first time. Inside out, wrong feet, very proud. So am I.", 'Leticia Gonzales', "Wrong feet is still socks on. Big day.", '🥹', 38],
        [omar, '1h', "Rented a room above a bakery for three nights. I wake up at four every morning to the smell of bread and I do not mind.", 'Gus Pyle', "Four a.m. bread is the only acceptable alarm.", '🥹', 21],
        [tomasz, '2h', "Sat on the shingle for an hour without taking a single photo. First time in years.", 'Mara Okonjo', "Those hours are where the next photos come from.", '🫡', 14],
        [dana, '2h', "Finished the first draft. It is too long and it is mostly wrong, but it exists, and it did not yesterday.", 'Ines Whitlock', "Existing is the hard part. Wrong is fixable.", '👏', 27],
        [leti, '3h', "Water was eleven degrees this morning. Swam for nine minutes, then stood in a towel for twenty. Ratio feels right.", 'Tomasz Reid', "The towel minutes are part of the swim.", '🌊', 19],
        [gus, '3h', "Repotted the basil. It looks worse. The internet says this is normal. I am trusting the internet.", 'Bex Halloran', "Give it four days. It sulks, then it grows.", '🥹', 12],
        [theo, '4h', "Sharpened every chisel in the drawer. Did not use any of them. That is a full Sunday for me.", 'Priya Raman', "Sharpening Sundays are underrated.", '🫡', 10],
        [ines, '5h', "Found a note in a second-hand book from 1986 that says \"You were right about the garden.\" I want to know so badly.", 'Dana Ferreira', "Some notes are better unsolved. This is one of them.", '🥹', 44],
        [priya, '5h', "Wrote three letters by hand and posted them. No reason. Felt like the right thing to do with an afternoon.", 'Leticia Gonzales', "Getting a letter is the best part of any week.", '👏', 18],
        [omar, '6h', "Missed the last ferry, so I sat by the harbour until it got dark. Better than whatever I had planned.", 'Wayne Tsai', "The harbour at dusk is the best free thing in town.", '🌊', 15],
        [dana, '7h', "Library has started lending sewing machines. I borrowed one and hemmed four pairs of trousers. Civilisation.", 'Bex Halloran', "Ours lends cake tins. Same energy.", '👏', 23],
        [tomasz, '8h', "Walked home the long way to hear the church bells practising. They got it wrong twice and started over each time.", 'Ines Whitlock', "The practice nights are better than Sunday.", '🥹', 13],
        [bex, '9h', "Toddler asleep by seven. Sat in the garden with tea until it went cold. Did not look at my phone. Well, until now.", 'Gus Pyle', "Until now is allowed.", '🥹', 29],
        [leti, '10h', "Made soup from whatever was in the fridge. It is unrepeatable and very good.", 'Omar Saleh', "The best soups are always the ones you can never make again.", '👏', 11],
        [theo, '12h', "Oiled the bench top. The whole workshop smells of linseed and I have no intention of leaving.", 'Priya Raman', "Linseed is the smell of a job finished.", '🫡', 8],
        [gus, '14h', "Fed the neighbour's cat while they were away. The cat has now decided I live there. I am being tolerated.", 'Bex Halloran', "Tolerated is the highest honour a cat can give.", '🥹', 34],
        [ines, '16h', "Rain all day. Did the crossword, lost to three clues, left them for tomorrow.", 'Dana Ferreira', "Tomorrow clues always solve themselves overnight.", '🤔', 7]
      ],
      'Harbour Watch': [
        [wayne, '6m', "Planning committee has pushed the harbour redevelopment item to the end of Thursday's agenda. That is where items go to be deferred.", 'Sam Idris', "I will be there. Bringing a flask.", '🤔', 24],
        [sam, '20m', "Council papers for Thursday are up. The seawall section is sixty pages and the summary is half a page.", 'Wayne Tsai', "Read page forty-one. That is where the cost change is.", '🫡', 31],
        [kshore, '38m', "Beach profile survey done at low water. The east end has dropped another twenty centimetres since March.", 'Nnamdi Eze', "Twenty since March matches the sediment model. Unfortunately.", '🌊', 18],
        [hreview, '1h', "Harbour Review: the fish market lease runs out next spring and nobody has asked the traders what happens next.", 'Dana Ferreira', "I spoke to four of them. None had been contacted.", '🤔', 42],
        [nnamdi, '1h', "Tide gauge is back online after a week. The missing week happened to include the highest tide of the month.", 'Kent Shoreline', "We have handheld readings for that tide if anyone needs them.", '🌊', 15],
        [leti, '2h', "Swim group noticed the new drainage outfall by the steps. It is not on any of the published plans.", 'Sam Idris', "Can you send a photo? I will ask the council for the permit.", '🤔', 27],
        [wayne, '2h', "Third contractor now named on the harbour scheme. The first two withdrew within a year of signing.", 'Harbour Review', "We are looking at the contract terms. More this week.", '🔥', 36],
        [dana, '3h', "Spent the morning with the last two full-time fishermen on the harbour. They were polite about the redevelopment and not optimistic.", 'Wayne Tsai', "Polite and not optimistic is the local position on most things.", '🥹', 22],
        [mike, '3h', "Harbour wall is closed again for repairs. The sign says two weeks. The last sign said two weeks in June.", 'Leticia Gonzales', "The June sign is still up on the other side.", '🤔', 13],
        [kshore, '4h', "Groyne inspection report out. Three of eleven need replacing within five years, which is two more than last time.", 'Nnamdi Eze', "The replacements are cheaper than the erosion. Every study says so.", '🫡', 20],
        [sam, '4h', "Freedom of information reply arrived. It says the survey exists and cannot be released because it is not finished. It was commissioned in 2021.", 'Wayne Tsai', "Appeal it. The same excuse failed last year.", '🔥', 47],
        [nnamdi, '5h', "Longshore drift on this coast runs east. Every beach recharge scheme pays for sand that ends up two towns over.", 'Kent Shoreline', "Two towns over is grateful, at least.", '🌊', 17],
        [hreview, '5h', "Harbour Review: the lifeboat station has raised the money for its new slipway. Work starts in the autumn.", 'Leticia Gonzales', "Good news for once. They deserve it.", '👏', 58],
        [wayne, '6h', "The redevelopment consultation had twenty-two responses. Twenty came from people who live within a mile of the harbour.", 'Dana Ferreira', "The other two were probably the contractors.", '🤔', 19],
        [leti, '7h', "Water quality flag at the harbour beach is amber today. Third time this month, always after heavy rain.", 'Nnamdi Eze', "Storm overflows. The discharge data is public if you know where to look.", '🌊', 25],
        [kshore, '8h', "Cliff fall near the old coastguard cottages overnight. No one hurt. The path is closed between the steps and the car park.", 'Michael O’Neal', "Walked past there yesterday. The crack was visible from the path.", '🫡', 33],
        [sam, '9h', "Council has reclassified the seafront shelters as heritage assets. That makes them harder to demolish, which may be the point.", 'Wayne Tsai', "It is the point. Read the councillor's email in the appendix.", '🤔', 21],
        [dana, '10h', "The harbour master has kept a handwritten log since 1998. He let me read it. It is better than any report the council has produced.", 'Harbour Review', "We would love to run extracts if he is willing.", '🥹', 39],
        [mike, '11h', "Seals back on the sandbank at low tide. Counted fourteen. Maddie counted zero because she was asleep.", 'Leticia Gonzales', "Fourteen is the most I have seen there.", '🌊', 28],
        [nnamdi, '12h', "Published the full dataset for the sediment study. Forty years of beach profiles, one spreadsheet, no paywall.", 'Kent Shoreline', "Thank you. We will add our readings to it.", '👏', 44],
        [wayne, '14h', "The seawall cost estimate has risen by 31 per cent since the last public figure. The council paper calls this a refinement.", 'Sam Idris', "Refinement is doing a lot of heavy lifting there.", '🔥', 52],
        [hreview, '16h', "Harbour Review: tide times for next week are printed on page twelve, as they have been every week since 1913.", 'Tomasz Reid', "Still the most reliable tide table in the county.", '🫡', 16],
        [kshore, '18h', "Spring tides this weekend. Expect water on the promenade near the lifeboat station around the evening high.", 'Leticia Gonzales', "Swim group has moved the Saturday meet to the west steps.", '🌊', 23],
        [sam, '20h', "Went back through ten years of harbour board minutes. The redevelopment was first proposed in 2014 and first costed in 2019.", 'Wayne Tsai', "Five years without a number. That tells you something.", '🤔', 30]
      ],
      'Expired Film': [
        [della, '8m', "Roll of Portra that expired in 2004, shot at 100, developed normal. Warm, grainy, and every frame usable. The fridge was kind to it.", 'Priya Raman', "Fridge-stored film from that era is always a gamble worth taking.", '🔥', 26],
        [priya, '24m', "Contact sheet from the weekend. Three frames worth printing out of thirty-six. That is a good roll.", 'Della Nwankwo', "Three out of thirty-six is an excellent roll for expired stock.", '👏', 21],
        [tomasz, '40m', "Half-frame camera means seventy-two frames per roll. I have been shooting the same roll for five weeks.", 'Ines Whitlock', "The first frames will be a surprise when you get it back.", '🥹', 15],
        [ines, '1h', "Bought a bag of unmarked film canisters at a car boot sale. No idea what is in them. Developing the first one tonight.", 'Della Nwankwo', "Clip test a short length first. Some of those will be slide film.", '🤔', 19],
        [della, '1h', "Rodinal at 1+100, stand development, one hour. The only way I will develop expired stock now.", 'Theo Ruiz', "Stand dev saved three rolls I thought were lost.", '🫡', 23],
        [jules, '2h', "Found a roll in my grandad's camera bag. Exposed, never developed. The last time the camera was used was 1991.", 'Priya Raman', "Please send it to a proper lab. Do not try that one at home.", '🥹', 48],
        [priya, '2h', "Darkroom is back up after the leak. Lost one box of paper. Kept the enlarger dry, which is all that matters.", 'Theo Ruiz', "The enlarger is the one thing you cannot replace easily.", '🫡', 17],
        [theo, '3h', "Scanner prototype now handles 120 film. The holder is 3D printed and slightly wonky and it works.", 'Tomasz Reid', "Wonky and working is the best stage of any project.", '👏', 29],
        [leti, '3h', "Took the disposable into the sea. The photos are all blue and slightly blurry and exactly how it felt.", 'Della Nwankwo', "Blue and blurry is correct for a sea swim.", '🌊', 22],
        [della, '4h', "Reminder for anyone buying expired film online: ask how it was stored. The date matters less than the loft it spent ten years in.", 'Ines Whitlock', "Lofts have ruined more film than time ever has.", '🫡', 37],
        [tomasz, '4h', "Pushed Tri-X two stops for the harbour at night. The grain is enormous and I love it.", 'Priya Raman', "Pushed Tri-X at night is its own look. Nothing else does it.", '🔥', 18],
        [ines, '5h', "First unmarked canister was black and white, probably FP4, probably 1980s. The photos are of someone's wedding. I do not know whose.", 'Dana Ferreira', "Post them. Someone might recognise it.", '🥹', 55],
        [priya, '5h', "Printing on fibre paper again after a year of resin-coated. Slower, harder, and the prints look like they weigh something.", 'Della Nwankwo', "Fibre prints always look heavier. It is not your imagination.", '👏', 20],
        [jules, '6h', "Photographed the record shop before it closes next month. Twelve frames, one roll of HP5, the owner in every one.", 'Tomasz Reid', "Those will matter more in ten years than today.", '🥹', 31],
        [della, '7h', "Colour shift on this roll of Superia is green in the shadows and magenta in the highlights. Keeping it. It looks like 1998.", 'Leticia Gonzales', "It looks exactly like my childhood photo albums.", '🔥', 24],
        [theo, '8h', "Built a film drying cabinet from an old wardrobe and a computer fan. No more dust on the negatives.", 'Priya Raman', "Please post the build. I need one.", '👏', 16],
        [tomasz, '9h', "Light leak down the left side of every frame. The seal has gone on the back door. Some of them look better for it.", 'Della Nwankwo', "Replace the seals and keep one frame with the leak on the wall.", '🤔', 12],
        [priya, '10h', "Portrait session on 120 today. Twelve frames, twelve decisions. I like how slow it makes everyone.", 'Ines Whitlock', "Twelve frames makes the sitter take it seriously too.", '🫡', 19],
        [ines, '11h', "Found out my local chemist still develops film. Same counter, same envelope, same woman behind the counter since 1994.", 'Tomasz Reid', "Give her all your business. Those counters are nearly gone.", '🥹', 42],
        [della, '12h', "Expired slide film cross-processed in C-41. Every photo looks like it was taken on a different planet. Recommend.", 'Priya Raman', "Cross-processing is the most fun you can have with a bad roll.", '🔥', 27],
        [leti, '14h', "Got the prints back from the swim roll. The lab tech wrote \"nice\" on the envelope.", 'Della Nwankwo', "Lab tech approval is the highest award in photography.", '🥹', 33],
        [jules, '16h', "Film camera I bought for the sleeve shoot turns out to have a shutter that sticks at 1/60. Every frame is 1/60 now.", 'Theo Ruiz', "One speed forces you to think about light. Could be worse.", '🤔', 10],
        [theo, '18h', "Scanner update: colour negatives now invert properly. Took three weeks and one very patient friend with a colour meter.", 'Tomasz Reid', "Colour inversion is where most scanner projects give up. Well done.", '👏', 21],
        [tomasz, '20h', "Out at Dungeness with a roll of Ektar from 2011. Sky came out purple. Leaving it purple.", 'Mara Okonjo', "Purple Dungeness is the correct Dungeness.", '🔥', 25],
        [priya, '22h', "Selenium toned the best print from the proofs wall. The blacks went deeper and the whites stayed put.", 'Della Nwankwo', "Selenium is the finishing touch nobody talks about.", '🫡', 14],
        [della, '1d', "Expired film group meets on Saturday. Bring a roll you are scared of and we will develop it together.", 'Ines Whitlock', "I will bring the wedding canisters.", '👏', 18]
      ]
    };
    Object.keys(TOPICAL).forEach(topic => TOPICAL[topic].forEach(([a, when, text, who, reply, emo, n]) => home.push({
      ...a, when, kind: 'text', feeds: [topic], runs: R(text), sum: 'One reply so far, from ' + who + '.',
      thread: [{ who, when: when, text: reply }], reacts: [[emo, n]]
    })));

    const byKind = (arr, k, n) => arr.filter(p => (p.kind || 'text') === k && !p.cw && !p.sensitive)[n || 0];
    const setLab = (p, id, by) => { if (p) p.labels = [{ id, by }]; };
    setLab(byKind(home, 'photo', 1), 'graphic-media', 'paper');
    setLab(byKind(home, 'text', 3), 'rude', 'blacksky');
    setLab(byKind(home, 'carousel', 0), 'ai-generated', 'artwatch');
    setLab(byKind(following, 'gif', 0), 'spoiler', 'artwatch');

    [...home, ...following, ...own].forEach(p => {
      const t = p.thread || [];
      p.replies = String(t.length + t.filter(r => r.child).length);
      // a check is never authored by the post: it comes from the verification record
      const rec = this.verifOf(p.handle);
      p.verified = !!rec;
    });
    // feed context: reposts and replies carry who/what they answer, so nothing lands in the feed without its thread
    const ctxStart = home.length;
    home.push(
      { ...nnamdi, when: '1h', kind: 'photo', ratio: '4 / 3', replies: '14', repostBy: mara,
        shots: [U(PIC.hero[1], 800)], alt: 'A survey pole planted in shingle at low tide, the old lighthouse behind it.',
        runs: R('Survey line 4 this morning. The bank has moved another two metres since the last storm. Full numbers go up on Friday.'),
        sum: 'Replies ask about the survey method and whether the council has seen the numbers.',
        thread: [{ who: 'Mara Okonjo', when: '40m', best: true, text: 'Reposting because this is the data the harbour hearing keeps estimating.' }],
        reacts: [['🤔', 18], ['👏', 6]] },
      { ...jules, when: '18m', kind: 'text', replies: '3',
        parent: { ...kat, when: '9m', text: 'He kept every negative he ever shot in a biscuit tin. We found forty years of the same back garden in there, in order, labelled by season.' },
        runs: R('My mum did this with cassette tapes. Every birthday, every Christmas, labelled in the same pen. Keep the tin somewhere dry.'),
        sum: 'Replies trade tips on storing old negatives and tapes.',
        thread: [{ who: 'Kat Feld', when: '12m', best: true, text: 'Somewhere dry is now the whole family project.' }],
        reacts: [['🥹', 9]] },
      { ...theo, when: '25m', kind: 'text', replies: '2',
        root: { ...nnamdi, when: '3h', text: 'Question for anyone at the harbour hearing: did the council say where the seawall cost figures came from?' },
        gap: 4,
        parent: { ...mara, when: '1h', text: 'The 2019 filing. The spec changed after the bid closed, which is why the number moved before any work started.' },
        runs: R('That matches the minutes. Page 14 has the revised spec and the date it was signed off.'),
        sum: 'Replies link the minutes and argue about who signed off the change.',
        thread: [{ who: 'Nnamdi Eze', when: '20m', best: true, text: 'Page 14, thank you. That is the date I was missing.' }],
        reacts: [['🫡', 7]] },
      { ...omar, when: '41m', kind: 'text', replies: '1',
        parent: { state: 'blocked' },
        runs: R('Flights were cancelled for us too. The rail route through Lille got us there by evening, if anyone is stuck.'),
        sum: 'One reply thanking him for the route.',
        thread: [{ who: 'Bex Halloran', when: '30m', text: 'Doing exactly this tomorrow. Thank you.' }],
        reacts: [['👏', 4]] },
      { ...mio, when: '2h', kind: 'text', replies: '0', repostBy: hana,
        replyTo: { name: 'Priya Raman', handle: '@priyaraman.photo' },
        runs: R('Yes, black-and-white is welcome. We keep a separate tank for it so nobody has to wait.'),
        sum: 'No replies yet.', thread: [], reacts: [['👏', 3]] }
    );
    const ctxIdx = home.slice(ctxStart).map((_, i) => ctxStart + i);
    const saved = [home[3], following[4]];
    home.slice(ctxStart).forEach((p, k) => following.splice(1 + k * 2, 0, p));
    const P = (n, h) => ({ name: n, handle: h, avatar: fa(h) });
    const TP = (who, when, kind, text, extra, reply, reacts) => ({ ...who, when, kind, replies: String(3 + text.length % 17), runs: R(text), sum: 'Replies are mostly agreeing, with one dissent.', thread: reply ? [{ who: reply[0], when: reply[1], best: true, text: reply[2] }] : [], reacts, ...extra });
    const rinP = P('Rin Nakamura', '@rin.computer'), damiP = P('Dami Ogunleye', '@dami.lol'), bjornP = P('Bjørn Haugen', '@bjornbuilds.bsky.social'), pixieP = P('Pixie Marlowe', '@pixelpixie@mastodon.art'), juniperP = P('Juniper Vale', '@mossgoblin@toot.cafe'), kikiP = P('Kiki Adebayo', '@kikiadebayo.xyz'), dezP = P('Desmond Achebe', '@dez@vinyl.club'), louP = P('Lou Ellen Pike', '@rodeolou.bsky.social'), gpP = P('Gurpreet Bains', '@gp@spokes.social'), harjitP = P('Harjit Sandhu', '@chaiandchess.paper.art'), meleP = P('Mele Tupou', '@saltymele.bsky.social'), sofiaP = P('Sofía Marín', '@sofiareads@shelves.club'), odetteP = P('Odette Mensah', '@odette.paper.social'), zeeP = P('Zainab Bello', '@zee@velo.town'), niaP = P('Nia Campbell', '@nia@nightshift.social');
    const tagged = [
      TP(rinP, '35m', 'photo', 'Flew over the ring on the way into San Jose. It looks smaller from up here and somehow more like a product render. #Apple', { ratio: '3 / 2', shots: [U('tag_apple_park.webp', 900)], alt: 'Aerial view of a huge ring-shaped building surrounded by trees and suburbs.' }, ['Bjørn Haugen', '20m', 'Everything Apple builds eventually looks like a product render.'], [['😮', 41], ['🔥', 9]]),
      TP(damiP, '2h', 'poll', 'Upgrading your phone this year or riding it out? #Apple', { poll: { opts: [['Upgrading', 34], ['Riding it out', 52], ['Switching platforms', 14]], total: 1288, left: '2d left' } }, ['Rin Nakamura', '1h', 'Riding it out. The battery is the only thing that has aged.'], [['🤔', 18]]),
      TP(bjornP, '5h', 'text', 'Set up a new Mac for my dad. Forty minutes, most of it explaining that the cloud is just someone else\u2019s computer. #Apple', {}, ['Clarence Abbott', '4h', 'As the dad in these stories, I would like it noted we are trying.'], [['😂', 52], ['🥹', 6]]),
      TP(pixieP, '1h', 'photo', 'Moodboard Monday. Every good brand book starts on a desk that looks like this. #design', { ratio: '4 / 3', shots: [U('tag_iphone_desk.webp', 900)], alt: 'A desk with an open brand guidelines book, pencils, a phone and a laptop.' }, ['Juniper Vale', '50m', 'The pencils are doing a lot of the work here.'], [['✨', 37]]),
      TP(P('Aaliyah Brooks', '@curlsandcode.dev'), '3h', 'text', 'Hot take: empty states deserve the same design review as the home screen. Most people meet your app empty. #design', {}, ['Pixie Marlowe', '2h', 'Empty states are the first impression nobody designs.'], [['👏', 44], ['🔥', 12]]),
      TP(juniperP, '6h', 'poll', 'Corner radii on cards: what are we doing? #design', { poll: { opts: [['8px', 22], ['12px', 41], ['16px or more', 29], ['Square, always', 8]], total: 642, left: 'Closed' } }, ['Aaliyah Brooks', '5h', '12px and I will not be taking questions.'], [['🤔', 21]]),
      TP(kikiP, '40m', 'photo', 'Courtside for tip-off. The sound of a full arena right before the ball goes up is unmatched. #NBA', { ratio: '3 / 2', shots: [U('tag_nba.webp', 900)], alt: 'Basketball players gathered at centre court for the opening tip-off in a packed arena.' }, ['Desmond Achebe', '30m', 'That half second before the toss is the whole sport.'], [['🏀', 58], ['🔥', 14]]),
      TP(dezP, '3h', 'text', 'Knicks and Celtics in the fourth quarter is my blood pressure medication, in the wrong direction. #NBA', {}, ['Dami Ogunleye', '2h', 'Brunson in the fourth should be studied.'], [['😂', 31]]),
      TP(damiP, '8h', 'poll', 'Best part of an NBA night? #NBA', { poll: { opts: [['Fourth quarter', 48], ['Highlights after', 19], ['The group chat', 33]], total: 904, left: '1d left' } }, null, [['🏀', 12]]),
      TP(louP, '1h', 'photo', 'Pregame flag in Glendale. Whatever happens next, this part gets me every time. #NFL', { ratio: '3 / 2', shots: [U('tag_nfl.webp', 900)], alt: 'A giant American flag spread across a football field before a playoff game, stands full.' }, ['Kwame Asante', '45m', 'The flyover is the only thing louder than that crowd.'], [['🏈', 49], ['🇺🇸', 12]]),
      TP(gpP, '4h', 'text', 'Week ten and I still cannot explain the overtime rules to my brother. I have stopped trying and just shout. #NFL', {}, ['DeShawn Carter', '3h', 'Shouting is the official explanation.'], [['😂', 27]]),
      TP(P('Kwame Asante', '@kwame.papersns.social'), '9h', 'poll', 'Sunday plan: one game properly or RedZone all day? #NFL', { poll: { opts: [['One game, properly', 36], ['RedZone all day', 64]], total: 1530, left: 'Closed' } }, ['Lou Ellen Pike', '8h', 'RedZone. I have a short attention span and no regrets.'], [['🏈', 22]]),
      TP(harjitP, '2h', 'photo', 'Empty stadium the morning after. You can still hear it if you stand still long enough. #CFB', { ratio: '4 / 3', shots: [U('pin_cfb_stadium.webp', 900)], alt: 'An empty college football stadium on a bright morning, the end zone painted in maroon.' }, ['Mele Tupou', '1h', 'Morning-after stadiums are the best stadiums.'], [['🏈', 33]]),
      TP(meleP, '5h', 'text', 'Rivalry week in college football is the only time my whole family agrees on anything, and it is that the refs are wrong. #CFB', {}, ['Fen Gallagher', '4h', 'Unity through shared grievance. Beautiful.'], [['😂', 46], ['🏈', 11]]),
      TP(P('Fen Gallagher', '@fen.boats'), '10h', 'poll', 'Best college football tradition? #CFB', { poll: { opts: [['Tailgates', 44], ['Marching bands', 27], ['Rivalry trophies', 29]], total: 711, left: '3d left' } }, null, [['🎺', 15]]),
      TP(sofiaP, '50m', 'photo', 'Took the 28 the whole way just to sit in it. Lisbon from a wooden tram seat is a different city. #Portugal', { ratio: '2 / 3', shots: [U('tag_lisbon_tram.webp', 900)], alt: 'A yellow Lisbon tram seen from inside another tram on a narrow Alfama street.' }, ['Odette Mensah', '30m', 'Go at seven in the morning and you will have it to yourself.'], [['🚋', 39], ['🥹', 8]]),
      TP(odetteP, '4h', 'text', 'Pastéis de nata ranking, day three: the one from the corner café beats the famous one. Fight me. #Portugal', {}, ['Zainab Bello', '3h', 'The corner café one is always the right answer.'], [['🥧', 42]]),
      TP(zeeP, '7h', 'poll', 'Portugal this summer: Lisbon or Porto first? #Portugal', { poll: { opts: [['Lisbon', 47], ['Porto', 53]], total: 586, left: '2d left' } }, ['Sofía Marín', '6h', 'Porto first. Save the hills for when your legs are ready.'], [['🇵🇹', 24]]),
      TP(niaP, '25m', 'photo', 'Printed the fediverse logo as a sticker and now my laptop has more federation than my government. #fediverse', { ratio: '16 / 9', shots: [U('pin_fediverse.webp', 900)], alt: 'Five glowing coloured spheres connected by light, forming the fediverse logo.' }, ['Juniper Vale', '15m', 'I need this sticker immediately.'], [['🌐', 36], ['✨', 10]]),
      TP(juniperP, '3h', 'text', 'Moved instances for the third time and kept every follower. Still feels like magic every single time. #fediverse', {}, ['Tamsin Okafor', '2h', 'Account portability is the most underrated feature on the web.'], [['🔥', 29]]),
      TP(P('Tamsin Okafor', '@tamsin@scholar.social'), '6h', 'poll', 'How did you first find the fediverse? #fediverse', { poll: { opts: [['A friend sent a link', 41], ['Left another site', 37], ['Work or research', 22]], total: 823, left: 'Closed' } }, null, [['🤔', 14]]),
      TP(rinP, '2h', 'text', 'Spun up my own PDS this weekend. My posts now live on a box under my desk and the timeline did not notice. #atproto', {}, ['Bjørn Haugen', '1h', 'The timeline not noticing is the whole point.'], [['🔥', 33], ['👏', 9]]),
      TP(bjornP, '8h', 'poll', 'Running your own PDS: tempted? #atproto', { poll: { opts: [['Already do', 18], ['Tempted', 47], ['Not my problem', 35]], total: 497, left: '1d left' } }, null, [['🤔', 11]])
    ];
    return { home, homeBase, ctxIdx, following, own, saved, tagged };
  }

  // every screen change starts at the top: the scroller is shared, so a stale offset would
  // otherwise carry over and leave the bar-hide flag set on a view that was never scrolled
  MFM_HINT = /\$\[|\*\*|<\/?(b|i|s|small|center|plain)>|~~|`|^>\s|\]\(https?:|:[a-z0-9_+-]*[a-z_][a-z0-9_+-]*:|\\\(|^\s*\S.*\s(search|検索)$/im;
  linkify(text, accent, onTag, onUser, emojis) {
    text = String(text == null ? '' : text);
    if (!this.MFM_HINT.test(text)) return this.linkPlain(text, (this._accentInk || accent), onTag, onUser);
    return this.mfm(text, accent, onTag, onUser, emojis);
  }
  // shortcodes that name a standard emoji; anything else is instance art and needs the note's emoji list
  SHORTCODES = { film_roll: '🎞️', camera: '📷', camera_with_flash: '📸', heart: '❤️', fire: '🔥', sparkles: '✨', tada: '🎉', star: '⭐', eyes: '👀', thinking: '🤔', thinking_face: '🤔', pray: '🙏', clap: '👏', thumbsup: '👍', '+1': '👍', ok_hand: '👌', wave: '👋', joy: '😂', sob: '😭', smile: '😄', blush: '😊', wink: '😉', cry: '😢', rofl: '🤣', sweat_smile: '😅', pleading_face: '🥺', skull: '💀', 100: '💯', coffee: '☕', tea: '🍵', cat: '🐱', dog: '🐶', sunny: '☀️', rain: '🌧️', ocean: '🌊', wave_sea: '🌊', moon: '🌙', rocket: '🚀', warning: '⚠️', white_check_mark: '✅', x: '❌', question: '❓', exclamation: '❗', bulb: '💡', memo: '📝', pushpin: '📌', link: '🔗', bookmark: '🔖', musical_note: '🎵', art: '🎨', books: '📚' };
  mfm(text, accent, onTag, onUser, emojis) {
    const MONO = "'IBM Plex Mono',monospace";
    const BR = () => ({ text: '', style: { display: 'block' } });
    const leaf = (s, st) => this.linkPlain(s, (this._accentInk || accent), onTag, onUser).map(r => ({ ...r, style: { ...st, ...r.style } }));
    const hex = (v) => /^[0-9a-f]{3,6}$/i.test(v || '') ? '#' + v : null;
    const num = (v, d, lo, hi) => { const n = parseFloat(v); return isNaN(n) ? d : Math.max(lo, Math.min(hi, n)); };
    const IB = { display: 'inline-block' };
    const surf = this._surf || '#fffefb', inkH = this._ink || '#16150f';
    const rgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(k => parseInt(h.substr(k, 2), 16)); };
    const lum = (c) => { const v = c.map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const legible = (h) => { const a = rgb(h), b = rgb(inkH), s0 = rgb(surf); for (let t = 1; t >= 0; t -= 0.08) { const c = a.map((v, k) => Math.round(v * t + b[k] * (1 - t))); if (cr(c, s0) >= 4.5) return 'rgb(' + c.join(',') + ')'; } return inkH; };
    const anim = (name, sp, base) => ({ ...IB, animation: name + ' ' + (sp || base) + ' ease-in-out 3' });
    const FN = {
      x2: () => ({ fontSize: '1.55em', lineHeight: 1.15, overflowWrap: 'anywhere' }), x3: () => ({ fontSize: '2.1em', lineHeight: 1.1, overflowWrap: 'anywhere' }), x4: () => ({ fontSize: '2.7em', lineHeight: 1.05, overflowWrap: 'anywhere' }),
      flip: (a) => ({ ...IB, transform: a.h && a.v ? 'scale(-1,-1)' : a.v ? 'scaleY(-1)' : 'scaleX(-1)' }),
      rotate: (a) => ({ ...IB, transform: 'rotate(' + num(a.deg, 90, -360, 360) + 'deg)' }),
      scale: (a) => ({ ...IB, transform: 'scale(' + num(a.x, 1, -2, 2) + ',' + num(a.y, 1, -2, 2) + ')' }),
      crop: (a) => ({ ...IB, clipPath: 'inset(' + ['top', 'right', 'bottom', 'left'].map(k => num(a[k], 0, 0, 100) + '%').join(' ') + ')' }),
      fade: (a) => ({ ...IB, animation: 'mfmFade ' + (a.speed || '1.5s') + ' ease-in-out 3' + (a.out ? ' reverse' : '') }),
      position: (a) => ({ ...IB, transform: 'translate(' + num(a.x, 0, -2, 2) + 'em,' + num(a.y, 0, -2, 2) + 'em)' }),
      fg: (a) => ({ color: hex(a.color) ? legible(hex(a.color)) : (this._accentInk || accent) }),
      bg: (a) => ({ background: 'color-mix(in oklab, ' + (hex(a.color) || accent) + ' 22%, transparent)', borderRadius: '3px', padding: '0 3px', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }),
      border: (a) => ({ ...IB, border: num(a.width, 1, 1, 3) + 'px ' + (/^(dashed|dotted|double)$/.test(a.style) ? a.style : 'solid') + ' ' + (hex(a.color) ? 'color-mix(in oklab, ' + hex(a.color) + ' 70%, var(--ink))' : 'var(--rule)'), borderRadius: a.radius != null ? num(a.radius, 0, 0, 20) + 'px' : '6px', padding: '1px 6px' }),
      font: (a) => a.monospace ? { fontFamily: MONO, fontSize: '0.9em' } : a.serif ? { fontFamily: "'Newsreader','Iowan Old Style',Georgia,serif" } : a.cursive || a.fantasy ? { fontFamily: "'Newsreader',Georgia,serif", fontStyle: 'italic' } : {},
      tada: (a) => anim('mfmTada', a.speed, '1s'), jelly: (a) => anim('mfmJelly', a.speed, '1s'),
      twitch: (a) => anim('mfmShake', a.speed, '.5s'), shake: (a) => anim('mfmShake', a.speed, '.5s'),
      jump: (a) => anim('mfmJump', a.speed, '.75s'), bounce: (a) => anim('mfmBounce', a.speed, '.75s'),
      spin: (a) => ({ ...IB, animation: 'mfmSpin ' + (a.speed || '1.5s') + ' linear 2' + (a.left ? ' reverse' : '') }),
      rainbow: (a) => ({ animation: 'mfmRainbow ' + (a.speed || '2s') + ' linear 3' }),
      sparkle: () => ({})
    };
    const matchClose = (s, i) => { let d = 1; for (let j = i; j < s.length; j++) { if (s[j] === '[') d++; else if (s[j] === ']' && !--d) return j; } return -1; };
    const TAGS = { b: { fontWeight: 650 }, i: { fontStyle: 'italic' }, s: { textDecoration: 'line-through' }, small: { fontSize: '0.8em', color: 'var(--ink2)' } };
    const fmtTime = (sec) => { const d = new Date(Number(sec) * 1000); return isNaN(d) ? String(sec) : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
    const inl = (s, st) => {
      const out = []; let buf = '', i = 0;
      const flush = () => { if (buf) { leaf(buf, st).forEach(r => out.push(r)); buf = ''; } };
      const push = (runs) => { flush(); runs.forEach(r => out.push(r)); };
      while (i < s.length) {
        const rest = s.slice(i);
        let m;
        if (rest.startsWith('<plain>') && (m = rest.indexOf('</plain>')) > 0) { flush(); out.push({ text: rest.slice(7, m), style: { ...st } }); i += m + 8; continue; }
        if (rest.startsWith('$[') && (m = /^\$\[([a-z0-9]+)(?:\.([^\s\]]+))?\s/i.exec(rest))) {
          const end = matchClose(s, i + m[0].length);
          if (end > 0) {
            const name = m[1].toLowerCase(), args = {};
            (m[2] || '').split(',').forEach(kv => { if (!kv) return; const [k, v] = kv.split('='); args[k] = v == null ? true : v; });
            const body = s.slice(i + m[0].length, end);
            if (name === 'blur') push(inl(body, st).map(r => ({ ...r, spoil: true })));
            else if (name === 'ruby') { const sp = body.trim().split(/\s+/); push([{ text: sp[0], style: { ...st } }, { text: sp.slice(1).join(' '), style: { ...st, fontSize: 'max(11px, 0.62em)', color: 'var(--ink2)', verticalAlign: '0.9em', marginLeft: '1px' } }]); }
            else if (name === 'unixtime') push([{ text: fmtTime(body.trim()), style: { ...st, fontFamily: MONO, fontSize: '0.85em', textDecoration: 'underline dotted', textUnderlineOffset: '3px' } }]);
            else { const f = FN[name]; push(inl(body, f ? { ...st, ...f(args), ...(f && /^(tada|jelly|twitch|shake|jump|bounce|spin|rainbow|fade)$/.test(name) ? {} : {}) } : st).map(r => FN[name] && /^(tada|jelly|twitch|shake|jump|bounce|spin|rainbow|fade)$/.test(name) ? { ...r, anim: true } : r)); }
            i = end + 1; continue;
          }
        }
        if ((m = /^\*\*([\s\S]+?)\*\*/.exec(rest))) { push(inl(m[1], { ...st, fontWeight: 650 })); i += m[0].length; continue; }
        if ((m = /^<(b|i|s|small)>([\s\S]+?)<\/\1>/.exec(rest))) { push(inl(m[2], { ...st, ...TAGS[m[1]] })); i += m[0].length; continue; }
        if ((m = /^<center>([\s\S]+?)<\/center>/.exec(rest))) { const rs = inl(m[1].trim(), st); push([BR(), ...rs.map(r => ({ ...r, style: { ...r.style, display: 'block', textAlign: 'center' } })), BR()]); i += m[0].length; continue; }
        if ((m = /^~~([^~\n]+)~~/.exec(rest))) { push(inl(m[1], { ...st, textDecoration: 'line-through' })); i += m[0].length; continue; }
        if ((m = /^`([^`\n]+)`/.exec(rest))) { push([{ text: m[1], style: { ...st, fontFamily: MONO, fontSize: '0.86em', background: 'var(--chip)', borderRadius: '4px', padding: '1px 5px' } }]); i += m[0].length; continue; }
        if ((m = /^\\\(([\s\S]+?)\\\)/.exec(rest))) { push([{ text: m[1], style: { ...st, fontFamily: "'Newsreader',Georgia,serif", fontStyle: 'italic' } }]); i += m[0].length; continue; }
        if ((m = /^\??\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/.exec(rest))) { push(inl(m[1], { ...st, color: this._accentInk || accent, fontWeight: 500, cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'color-mix(in oklab, currentColor 35%, transparent)', textUnderlineOffset: '3px' })); i += m[0].length; continue; }
        if ((m = /^:([a-z0-9_+-]*[a-z_][a-z0-9_+-]*):/i.exec(rest)) && emojis && emojis[m[1]]) { push([{ text: '', label: ':' + m[1] + ':', style: { ...st, display: 'inline-block', height: '1.6em', minWidth: '1.6em', verticalAlign: '-0.42em', margin: '0 1px', background: "center/contain no-repeat url('" + emojis[m[1]] + "')" } }]); i += m[0].length; continue; }
        if ((m = /^:([a-z0-9_+-]*[a-z_0-9][a-z0-9_+-]*):/i.exec(rest)) && this.SHORTCODES[m[1].toLowerCase()]) { push([{ text: this.SHORTCODES[m[1].toLowerCase()], style: { ...st, ...this.e3d(this.SHORTCODES[m[1].toLowerCase()]), fontFamily: this.EMOJI_FONT, fontSize: '1.15em', lineHeight: 1 } }]); i += m[0].length; continue; }
        if ((m = /^:([a-z0-9_+-]*[a-z_][a-z0-9_+-]*):/i.exec(rest))) { push([{ text: m[1], style: { ...st, display: 'inline-block', fontFamily: MONO, fontSize: 'max(11px, 0.7em)', lineHeight: 1.5, padding: '0 6px', borderRadius: '999px', background: 'var(--chip)', color: 'var(--ink2)', verticalAlign: '0.12em' } }]); i += m[0].length; continue; }
        if ((m = /^(?:\*([^*\s][^*\n]*?)\*|<i>([\s\S]+?)<\/i>)/.exec(rest))) { push(inl(m[1] || m[2], { ...st, fontStyle: 'italic' })); i += m[0].length; continue; }
        buf += s[i]; i++;
      }
      flush();
      return out;
    };
    const out = [], lines = text.split('\n');
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (li && out.length) out.push(BR());
      if (/^```/.test(line)) {
        const code = []; li++;
        while (li < lines.length && !/^```/.test(lines[li])) code.push(lines[li++]);
        out.push({ text: code.join('\n'), style: { display: 'block', whiteSpace: 'pre', overflowX: 'auto', fontFamily: MONO, fontSize: '12px', lineHeight: 1.55, background: 'var(--chip)', color: 'var(--ink)', borderRadius: '8px', padding: '10px 12px', margin: '8px 0' } });
        continue;
      }
      if (/^\\\[/.test(line)) {
        const mm = []; let l = line.replace(/^\\\[/, '');
        while (!/\\\]\s*$/.test(l) && li < lines.length - 1) { mm.push(l); l = lines[++li]; }
        mm.push(l.replace(/\\\]\s*$/, ''));
        out.push({ text: mm.join(' ').trim(), style: { display: 'block', textAlign: 'center', fontFamily: "'Newsreader',Georgia,serif", fontStyle: 'italic', fontSize: '1.1em', margin: '6px 0' } });
        continue;
      }
      let m;
      if ((m = /^>\s?(.*)$/.exec(line))) {
        const kids = inl(m[1], { color: 'var(--ink2)' });
        while (li + 1 < lines.length && /^>\s?/.test(lines[li + 1])) { kids.push(BR()); inl(lines[++li].replace(/^>\s?/, ''), { color: 'var(--ink2)' }).forEach(k => kids.push(k)); }
        if (out.length && out[out.length - 1].text === '' && out[out.length - 1].style.display === 'block') out.pop();
        out.push({ text: '', kids: kids.map(k => k.anim ? { text: k.text, style: k.style, tap: k.tap, spoil: k.spoil } : k), style: { display: 'block', borderLeft: '2px solid var(--rule)', paddingLeft: '12px', margin: '4px 0' } });
        continue;
      }
      if ((m = /^\s*(\S.*?)\s+(?:search|検索|\[search\]|\[検索\])$/i.exec(line))) {
        const qq = m[1];
        const go = (e) => { if (e && e.stopPropagation) e.stopPropagation(); this.setState({ search: true, searchQ: qq, engaged: true, reader: null, act: null, story: null, tag: null }); };
        out.push({ text: qq, tap: go, style: { display: 'inline-block', margin: '6px 0', minWidth: '58%', maxWidth: 'calc(100% - 78px)', boxSizing: 'border-box', verticalAlign: 'middle', padding: '8px 12px', border: '1px solid var(--rule)', borderRight: 'none', borderRadius: '10px 0 0 10px', background: 'var(--surface)', color: 'var(--ink)', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } });
        out.push({ text: 'Search', tap: go, style: { display: 'inline-block', margin: '6px 0', verticalAlign: 'middle', padding: '8px 13px', border: '1px solid ' + (this._accentFill || accent), borderRadius: '0 10px 10px 0', background: this._accentFill || accent, color: '#fffefb', fontWeight: 600, fontSize: '0.92em', cursor: 'pointer' } });
        continue;
      }
      inl(line, {}).forEach(r => out.push(r));
    }
    return out.map(r => r.anim ? { text: r.text, style: r.style, tap: r.tap, spoil: r.spoil } : r);
  }
  linkPlain(text, accent, onTag, onUser) {
    const EMO = /^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F1E6}-\u{1F1FF}]/u;
    const link = { color: this._accentInk || accent, fontWeight: 500, cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'color-mix(in oklab, currentColor 35%, transparent)', textUnderlineOffset: '3px' };
    const pipes = text.split(/\|\|([^|]+)\|\|/g);
    if (pipes.length > 1) {
      const out = [];
      pipes.forEach((chunk, i) => {
        if (!chunk) return;
        if (i % 2) out.push({ text: chunk, style: {}, spoil: true });
        else this.linkPlain(chunk, (this._accentInk || accent), onTag, onUser).forEach(r => out.push(r));
      });
      return out;
    }
    return text
      .split(/(#[\p{L}\p{N}_]+|@[A-Za-z0-9_.\-]+(?:@[A-Za-z0-9.\-]*[A-Za-z0-9])?|https?:\/\/[^\s]+|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F1E6}-\u{1F1FF}]+)/gu)
      .filter(Boolean)
      .map(part => {
        const c = part.charAt(0);
        if (c === '#') return { text: this._keepHash ? part : part.slice(1), style: link, tap: onTag ? (e) => { e.stopPropagation(); onTag(part.toLowerCase()); } : null };
        if (c === '@') return { text: part, style: link, tap: onUser ? (e) => { e.stopPropagation(); onUser(part); } : null };
        if (/^https?:/.test(part)) return { text: part.replace(/^https?:\/\/(www\.)?/, ''), style: link };
        if (EMO.test(part)) return this.emoSplit(part).map(g => ({ text: g, style: { ...this.e3d(g), fontFamily: this.EMOJI_FONT, fontSize: '1.15em', lineHeight: 1 } }));
        return { text: part, style: {} };
      }).flat();
  }

  VERIF = {
    'mara.paper.social': [{ by: 'Bluesky', date: 'May 26, 2026', trusted: false }],
    'priyaraman.photo': [{ by: 'Bluesky', date: 'Feb 3, 2026', trusted: false }, { by: 'The Longshore', date: 'Mar 14, 2026', trusted: true }],
    'leticia.bsky.social': [{ by: 'Bluesky', date: 'Aug 9, 2025', trusted: false }],
    'mikeoneal.blacksky.app': [{ by: 'Blacksky', date: 'Jan 22, 2026', trusted: true }]
  };
  verifOf(handle) {
    const h = String(handle || '').replace(/^@/, '').toLowerCase();
    if (!h || h.indexOf('@') > -1) return null;
    return this.VERIF[h] || null;
  }

  // Fediverse link verification (Mastodon rel=me): a profile field is confirmed when the page
  // it points at carries a link back to this profile. Per-link, never account-wide.
  LIVE_EVENTS = [
    { id: 'nba', league: 'NBA', watch: 'nba.com/watch', watchOn: 'NBA League Pass', title: 'Celtics v Knicks', clock: 'Q4 · 4:12', venue: 'TD Garden, Boston · Started 7:30pm ET', posting: '2.4K', words: ['#nba', 'knicks', 'celtics', 'brunson'], tag: '#NBA',
      home: { name: 'Celtics', short: 'BOS', score: 88, color: '#007a33' }, away: { name: 'Knicks', short: 'NYK', score: 91, color: '#f58426' },
      moments: [
        { t: 'Q4 4:12', text: 'Brunson three from the left wing. Knicks lead for the first time since the first quarter.', score: 'BOS 88 – 91 NYK', big: true },
        { t: 'Q4 5:03', text: 'Celtics timeout after a 9–0 Knicks run.', score: 'BOS 88 – 88 NYK' },
        { t: 'Q4 8:40', text: 'Tatum and-one. Celtics stretch the lead to eleven again.', score: 'BOS 86 – 75 NYK', big: true },
        { t: 'Q3 0:00', text: 'End of the third quarter.', score: 'BOS 78 – 70 NYK' },
        { t: 'Q2 0:00', text: 'Half time. Brunson has 17, Tatum 15.', score: 'BOS 52 – 47 NYK' },
        { t: 'Q1 12:00', text: 'Tip-off.', score: '' }
      ],
      sim: { kind: 'nba', start: 252, rate: 1, posting: 2400, ppm: 3, lines: [['Brunson', 31], ['Tatum', 27]],
        final: 'Final. Knicks win in Boston. Brunson finishes with 36.', finalHid: 'Final whistle. Open the score when you are ready.',
        plays: [
          { at: 220, t: 'Q4 3:40', text: 'Tatum drives baseline for the layup.', hid: 'Celtics score', h: 2, who: 'Tatum' },
          { at: 178, t: 'Q4 2:58', text: 'Hart makes both free throws.', hid: 'Knicks score', a: 2 },
          { at: 130, t: 'Q4 2:10', text: 'Brown three from the corner. All square.', hid: 'Scoring play', h: 3, big: true },
          { at: 82, t: 'Q4 1:22', text: 'Brunson pull-up jumper from the elbow.', hid: 'Scoring play', a: 2, who: 'Brunson', big: true },
          { at: 31, t: 'Q4 0:31', text: 'Tatum fadeaway over Anunoby. Tied again.', hid: 'Scoring play', h: 2, who: 'Tatum', big: true },
          { at: 4, t: 'Q4 0:04', text: 'Brunson step-back three.', hid: 'Scoring play', a: 3, who: 'Brunson', big: true }
        ] } },
    { id: 'epl', league: 'Premier League', watch: 'skysports.com/watch', watchOn: 'Sky Sports', title: 'Brighton v Arsenal', clock: "71'", venue: 'Amex Stadium, Brighton · Kick-off 8:00pm', posting: '1.1K', words: ['#premierleague', 'arsenal', 'brighton'], tag: '#PremierLeague',
      home: { name: 'Brighton', short: 'BHA', score: 1, color: '#0057b8' }, away: { name: 'Arsenal', short: 'ARS', score: 3, color: '#db0007' },
      moments: [
        { t: "66'", text: 'Goal, Arsenal. Havertz heads in from the corner.', score: 'BHA 1 – 3 ARS', big: true },
        { t: "58'", text: 'Goal, Brighton. Rutter finishes low at the near post.', score: 'BHA 1 – 2 ARS', big: true },
        { t: "46'", text: 'Second half under way. Brighton bring on Mitoma.', score: '' },
        { t: "34'", text: 'Goal, Arsenal. Ødegaard from the edge of the box.', score: 'BHA 0 – 2 ARS', big: true },
        { t: "23'", text: 'Goal, Arsenal. Saka cuts inside and curls it in.', score: 'BHA 0 – 1 ARS', big: true },
        { t: "1'", text: 'Kick-off.', score: '' }
      ],
      sim: { kind: 'soccer', start: 4260, end: 5640, rate: 6, posting: 1100, ppm: 2, lines: [['Saka', "23'"], ['Rutter', "58'"], ['Ødegaard', "34'"], ['Havertz', "66'"]],
        final: 'Full time. Arsenal hold on at the Amex.', finalHid: 'Full time. Open the score when you are ready.',
        plays: [
          { at: 4680, t: "78'", text: 'Arsenal change: Trossard on for Saka.' },
          { at: 5040, t: "84'", text: 'Goal, Brighton. Welbeck heads in at the back post.', hid: 'Scoring play', h: 1, who: 'Welbeck', big: true },
          { at: 5400, t: "90'", text: 'Four minutes of added time.' },
          { at: 5580, t: "90+3'", text: 'Raya saves from Mitoma at the near post.' }
        ] } }
  ];
  liveEndT(s) { return s.kind === 'nba' ? s.start / s.rate : (s.end - s.start) / s.rate; }
  liveNow() {
    const t = this.state.liveT || 0;
    if (this._ln && this._lnT === t) return this._ln;
    const out = {};
    const fmtN = (n) => n >= 1000 ? (n / 1000).toFixed(1) + 'K' : String(n);
    this.LIVE_EVENTS.forEach(ev => {
      const s = ev.sim, nba = s.kind === 'nba', endT = this.liveEndT(s);
      const g = nba ? Math.max(0, s.start - s.rate * t) : Math.min(s.end, s.start + s.rate * t);
      const done = t >= endT;
      let clock;
      if (nba) clock = 'Q4 · ' + Math.floor(g / 60) + ':' + String(Math.floor(g % 60)).padStart(2, '0');
      else { const m = Math.floor(g / 60); clock = m > 90 ? '90+' + (m - 90) + "'" : m + "'"; }
      const fired = s.plays.filter(p => nba ? p.at >= g : p.at <= g);
      let hs = ev.home.score, as = ev.away.score;
      const lines = s.lines.map(l => l.slice()), moms = [];
      const line = () => ev.home.short + ' ' + hs + ' – ' + as + ' ' + ev.away.short;
      fired.forEach(p => {
        hs += p.h || 0; as += p.a || 0;
        if (p.who) { if (nba) { const L = lines.find(l => l[0] === p.who); if (L) L[1] += (p.h || p.a || 0); } else lines.push([p.who, p.t]); }
        moms.unshift({ t: p.t, text: p.text, hid: p.hid, big: p.big, score: (p.h || p.a) ? line() : '' });
      });
      if (done) moms.unshift({ t: nba ? 'Final' : 'FT', text: s.final, hid: s.finalHid, big: true, score: line() });
      const last = fired.length ? (nba ? (s.start - fired[fired.length - 1].at) / s.rate : (fired[fired.length - 1].at - s.start) / s.rate) : -20;
      const ago = Math.max(0, Math.round(t - (done ? endT : last)));
      out[ev.id] = {
        live: !done, done, gone: t > endT + 30, home: hs, away: as, clock: done ? (nba ? 'Final' : 'Full time') : clock,
        lines: nba ? lines.map(([n, v]) => [n, v + ' pts']) : lines,
        moments: moms.concat(ev.moments), posting: fmtN(s.posting + Math.round(Math.min(t, endT) * s.ppm)),
        updated: ago < 5 ? 'Updated just now' : ago < 60 ? 'Updated ' + ago + ' seconds ago' : 'Updated ' + Math.floor(ago / 60) + ' min ago'
      };
    });
    this._ln = out; this._lnT = t;
    return out;
  }
  liveScore(sc) {
    const L = this.liveNow()[sc.event];
    if (!L) return sc;
    return { ...sc, home: { ...sc.home, score: L.home }, away: { ...sc.away, score: L.away }, status: L.live ? 'Live' : 'Final', clock: L.clock, lines: L.lines, updated: L.updated };
  }
  LABELS = {
    'graphic-media': { name: 'Graphic media', desc: 'Violent or bloody imagery.', severity: 'alert', blurs: 'media', def: 'warn', adult: true },
    'rude': { name: 'Rude', desc: 'Posts written to provoke or demean rather than argue.', severity: 'alert', blurs: 'content', def: 'warn' },
    'spam': { name: 'Spam', desc: 'Unsolicited posts sent in bulk.', severity: 'alert', blurs: 'content', def: 'hide' },
    'impersonation': { name: 'Impersonation', desc: 'An account presenting itself as someone it is not.', severity: 'alert', blurs: 'none', def: 'warn' },
    'ai-generated': { name: 'AI-generated', desc: 'Images or audio produced by a generative model.', severity: 'inform', blurs: 'none', def: 'warn' },
    'spoiler': { name: 'Spoiler', desc: 'Plot details for something released in the last month.', severity: 'inform', blurs: 'media', def: 'warn' }
  };
  LABELERS = [
    { id: 'paper', name: 'Paper Moderation', handle: '@mod.paper.social', builtin: true, labels: ['spam', 'impersonation', 'graphic-media', 'rude'] },
    { id: 'blacksky', name: 'Blacksky Moderation', handle: '@blacksky.app', labels: ['rude', 'impersonation'] },
    { id: 'artwatch', name: 'Art Watch', handle: '@artwatch.bsky.social', labels: ['ai-generated', 'spoiler'] }
  ];
  labelerOf(id) { return this.LABELERS.filter(l => l.id === id)[0] || null; }
  labelerActive(l) { return !!l && (l.builtin || !!(this.state.labelerOn || {})[l.id]); }
  storeBuild() { const d = this.props.distribution; return d === 'appstore' || d === 'playstore'; }
  adultOff() { return !this.state.adult || this.storeBuild(); }
  labelSetting(id) {
    const def = this.LABELS[id]; if (!def) return 'ignore';
    if (def.adult && this.adultOff()) return 'hide';
    return (this.state.labelPrefs || {})[id] || def.def;
  }
  // the first active label wins: one post shows one cover, never a stack of them
  labelFor(p) {
    const list = (p && p.labels) || [];
    for (let i = 0; i < list.length; i++) {
      const def = this.LABELS[list[i].id], lr = this.labelerOf(list[i].by);
      if (!def || !this.labelerActive(lr)) continue;
      const set = this.labelSetting(list[i].id);
      if (set === 'ignore') continue;
      return {
        id: list[i].id, name: def.name, desc: def.desc, severity: def.severity, setting: set,
        by: lr.name, byId: lr.id, byHandle: lr.handle, locked: !!(def.adult && this.adultOff()),
        blurs: set === 'hide' ? 'content' : (def.blurs === 'none' ? 'chip' : def.blurs)
      };
    }
    return null;
  }
  ICON_MAP = {"live":["dot_radiowaves_left_right","dot_radiowaves_left_right","sensors"],"waveform":["waveform","waveform","graphic_eq"],"closed-captioning":["captions_bubble","captions_bubble_fill","closed_caption"],"fediverse":["globe","globe","public"],"rss":["dot_radiowaves_right","dot_radiowaves_right","rss_feed"],"youtube":["play_rectangle","play_rectangle_fill","smart_display"],"microblog":["bubble_left_bubble_right","bubble_left_bubble_right_fill","forum"],"tray-down":["square_arrow_down","square_arrow_down_fill","download"],"tray-up":["square_arrow_up","square_arrow_up_fill","upload"],"req-accept":["person_crop_circle_badge_checkmark","person_crop_circle_fill_badge_checkmark","how_to_reg"],"req-decline":["person_crop_circle_badge_xmark","person_crop_circle_fill_badge_xmark","person_remove"],"starter-pack":["square_stack_3d_up","square_stack_3d_up_fill","stacks"],"collection":["rectangle_stack_person_crop","rectangle_stack_person_crop_fill","recent_actors"],"thread":["ellipses_bubble","ellipses_bubble_fill","sms"],"thread-tree":["list_bullet_indent","list_bullet_indent","account_tree"],"note-pencil":["square_pencil","square_pencil_fill","edit_note"],"prohibit":["nosign","nosign","block"],"flag":["flag","flag_fill","flag"],"at":["at","at","alternate_email"],"list-plus":["text_badge_plus","text_badge_plus","playlist_add"],"warning-diamond":["exclamationmark_octagon","exclamationmark_octagon_fill","dangerous"],"eye-slash":["eye_slash","eye_slash_fill","visibility_off"],"eye":["eye","eye_fill","visibility"],"info":["info_circle","info_circle_fill","info"],"shield-check":["checkmark_shield","checkmark_shield_fill","verified_user"],"lock":["lock","lock_fill","lock"],"hourglass":["hourglass","hourglass","hourglass_top"],"bell-ringing":["bell_badge","bell_badge_fill","notifications_active"],"broadcast":["antenna_radiowaves_left_right",null,"sensors"],"arrow-left":["arrow_left",null,"arrow_back"],"arrow-right":["arrow_right",null,"arrow_forward"],"arrow-up":["arrow_up",null,"arrow_upward"],"arrow-up-right":["arrow_up_right",null,"north_east"],"battery-full":["battery_100",null,"battery_full"],"bookmark-simple":["bookmark","bookmark_fill","bookmark"],"cell-signal-full":["antenna_radiowaves_left_right",null,"signal_cellular_alt"],"chat-teardrop-text":["bubble_left","bubble_left_fill","chat_bubble"],"chat-teardrop-dots":["ellipses_bubble","ellipses_bubble_fill","chat"],"envelope-simple":["envelope","envelope_fill","mail"],"export":["square_arrow_up",null,"ios_share"],"gear":["gear_alt","gear_alt_fill","settings"],"gif":["film",null,"gif"],"globe-simple":["globe",null,"language"],"hand-heart":["heart","heart_fill","favorite"],"hash":["number",null,"tag"],"tag":["tag","tag_fill","sell"],"house":["house","house_fill","home"],"magnifying-glass":["search",null,"search"],"pencil-simple":["pencil",null,"edit"],"pencil-simple-line":["square_pencil","square_pencil_fill","edit_note"],"play":["play","play_fill","play_arrow"],"play-circle":["play_circle","play_circle_fill","play_circle"],"push-pin":["pin","pin_fill","push_pin"],"seal-check":["checkmark_seal","checkmark_seal_fill","verified"],"share-network":["arrowshape_turn_up_right","arrowshape_turn_up_right_fill","share"],"sidebar-simple":["sidebar_left",null,"left_panel_open"],"sign-out":["square_arrow_left",null,"logout"],"smiley":["smiley","smiley_fill","mood"],"sparkle":["sparkles","sparkles","auto_awesome"],"user-plus":["person_badge_plus","person_badge_plus_fill","person_add"],"wifi-high":["wifi",null,"wifi"],"x":["xmark",null,"close"],"android-logo":["device_phone_portrait",null,"android"],"apple-logo":["device_phone_portrait",null,"phone_iphone"],"bell":["bell","bell_fill","notifications"],"bell-slash":["bell_slash","bell_slash_fill","notifications_off"],"book-open-text":["book","book_fill","menu_book"],"check":["checkmark",null,"check"],"check-circle":["checkmark_circle","checkmark_circle_fill","check_circle"],"circle":["circle","circle_fill","circle"],"image":["photo","photo_fill","image"],"list-dashes":["list_bullet",null,"format_list_bulleted"],"plus":["plus",null,"add"],"plus-square":["plus_square","plus_square_fill","add_box"],"squares-four":["square_grid_2x2","square_grid_2x2_fill","grid_view"],"text-aa":["textformat_size",null,"format_size"],"trend-up":["arrow_up_right",null,"trending_up"],"user":["person","person_fill","person"],"user-check":["person_crop_circle_badge_checkmark","person_crop_circle_badge_checkmark","how_to_reg"],"users":["person_2","person_2_fill","group"],"squares-four-alt":["square_grid_2x2","square_grid_2x2_fill","grid_view"],"pause":["pause","pause_fill","pause"],"dots-three":["ellipsis",null,"more_horiz"],"repeat":["arrow_2_circlepath",null,"sync"],"quotes":["text_quote",null,"format_quote"],"link":["link",null,"link"],"warning":["exclamationmark_triangle",null,"report"],"dots-circle":["ellipsis_circle","ellipsis_circle_fill","more_horiz"],"sliders":["slider_horizontal_3",null,"tune"],"trash":["trash","trash_fill","delete"],"chart-bar":["chart_bar","chart_bar_fill","bar_chart"],"link-simple":["link",null,"link"],"heart-slash":["heart_slash","heart_slash_fill","heart_broken"],"paper-plane-tilt":["paperplane","paperplane_fill","send"],"music-note":["music_note","music_note","music_note"],"caret-down":["chevron_down","chevron_down","keyboard_arrow_down"],"list":["menu","menu","menu"],"caret-up":["chevron_up","chevron_up","keyboard_arrow_up"],"video-camera":["videocam","videocam_fill","videocam"],"arrows-clockwise":["arrow_2_circlepath","arrow_2_circlepath","flip_camera_ios"],"users-three":["person_2","person_2_fill","group"],"camera-rotate":["camera_rotate","camera_rotate_fill","flip_camera_ios"],"speaker-simple-x":["speaker_slash","speaker_slash_fill","volume_off"],"speaker-simple-high":["speaker_3","speaker_3_fill","volume_up"],"timer":["timer","timer_fill","timer"],"lightning":["bolt","bolt_fill","bolt"],"gauge":["speedometer","speedometer","speed"],"magic-wand":["wand_stars","wand_stars","auto_fix_high"],"caret-right":["chevron_right",null,"chevron_right"]};
  icoCls(os, name, fill) {
    const e = this.ICON_MAP[name]; if (!e) return 'ph ph-' + name;
    if (os === 'ios') return 'f7-icons';
    return 'material-symbols-rounded' + (fill ? ' msf' : '');
  }
  icoLig(os, name, fill) {
    const e = this.ICON_MAP[name]; if (!e) return '';
    if (os === 'ios') return (fill && e[1]) ? e[1] : e[0];
    return e[2];
  }
  ico(os, name, fill) { return { cls: this.icoCls(os, name, fill), lig: this.icoLig(os, name, fill) }; }
  // the reader's action row mirrors the timeline card: reply, repost/quote, react, bookmark, more
};
