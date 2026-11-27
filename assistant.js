/* Sprig — Haven's watercolor helper.
   Runs entirely in the browser: no network calls, nothing leaves the device.
   It understands plain-language requests about the user's plan and can change it. */
(() => {
  const $ = s => document.querySelector(s);
  const Haven = window.Haven;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const el = {
    wrap: $('#sprig'), btn: $('#sprigBtn'), art: $('#sprigBtn .sprig-art'), panel: $('#sprigPanel'),
    log: $('#sprigLog'), chips: $('#sprigChips'), form: $('#sprigForm'), input: $('#sprigInput'),
    close: $('#sprigClose'), bubble: $('#sprigBubble'), bubbleText: $('#sprigBubbleText'), bubbleClose: $('#sprigBubbleClose'),
    avatar: $('#sprigAvatar')
  };

  // Small static copy of the character for the panel header
  const mini = el.art.cloneNode(true); mini.querySelector('.sp-shadow')?.remove(); el.avatar.append(mini);

  /* ---------------- Character life: eyes follow the cursor ---------------- */
  let eyeRaf = 0;
  addEventListener('pointermove', e => {
    if (reduced || eyeRaf) return;
    eyeRaf = requestAnimationFrame(() => {
      eyeRaf = 0;
      const r = el.btn.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * .6);
      const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 260);
      el.art.style.setProperty('--ex', (dx / d * 3 * k).toFixed(2) + 'px');
      el.art.style.setProperty('--ey', (dy / d * 2.4 * k).toFixed(2) + 'px');
    });
  }, { passive: true });
  const happy = () => { el.wrap.classList.remove('happy'); void el.wrap.offsetWidth; el.wrap.classList.add('happy'); setTimeout(() => el.wrap.classList.remove('happy'), 1300); };

  /* ---------------- Speech bubble ---------------- */
  let bubbleT;
  function nudge(text, ms = 9000) {
    if (!el.panel.hidden || Haven.demoing) return;
    el.bubbleText.textContent = text; el.bubble.hidden = false; happy();
    clearTimeout(bubbleT); bubbleT = setTimeout(() => (el.bubble.hidden = true), ms);
  }
  el.bubbleClose.addEventListener('click', () => { el.bubble.hidden = true; });
  el.bubbleText.addEventListener('click', () => { el.bubble.hidden = true; open(); });

  /* ---------------- Panel open / close ---------------- */
  let greeted = false;
  function open() {
    if (!el.panel.hidden) return;
    el.bubble.hidden = true;
    el.panel.hidden = false; el.panel.classList.remove('closing');
    el.btn.setAttribute('aria-expanded', 'true');
    if (!greeted) {
      greeted = true;
      const d = Haven.compute();
      bot(`Hi, I'm **Sprig** 🌱 — Haven's little helper. I live right here in your browser, so nothing you tell me leaves this device.\n\nYour plan is **${d.pct}% ready** right now. What can I help with?`,
        [chip('How much water do we need?'), chip('What should I do first?'), chip('We live in earthquake country'), chip('Switch to night mode')]);
    }
    setTimeout(() => el.input.focus({ preventScroll: true }), 60);
  }
  function close() {
    if (el.panel.hidden) return;
    el.btn.setAttribute('aria-expanded', 'false');
    if (reduced) { el.panel.hidden = true; return; }
    el.panel.classList.add('closing');
    setTimeout(() => { el.panel.hidden = true; el.panel.classList.remove('closing'); }, 200);
    el.btn.focus({ preventScroll: true });
  }
  el.btn.addEventListener('click', () => (el.panel.hidden ? open() : close()));
  el.close.addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.panel.hidden) close(); });
  document.querySelectorAll('[data-open-sprig]').forEach(b => b.addEventListener('click', open));

  /* ---------------- Messages ---------------- */
  function richText(node, text) {
    // **bold** only; everything else is plain text (no HTML injection possible)
    text.split(/(\*\*[^*]+\*\*)/).forEach(part => {
      if (/^\*\*[^*]+\*\*$/.test(part)) { const b = document.createElement('b'); b.textContent = part.slice(2, -2); node.append(b); }
      else if (part) node.append(document.createTextNode(part));
    });
  }
  function add(role, text, cls = '') {
    const m = document.createElement('div'); m.className = `msg ${role} ${cls}`.trim();
    if (role === 'user') m.textContent = text; else richText(m, text);
    el.log.append(m); el.log.scrollTop = el.log.scrollHeight; return m;
  }
  function setChips(list = []) {
    el.chips.textContent = '';
    list.forEach((c, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = c.label;
      b.style.animationDelay = i * 60 + 'ms';
      b.addEventListener('click', () => { if (c.act) { c.act(); } else send(c.say || c.label); });
      el.chips.append(b);
    });
  }
  const chip = (label, say) => ({ label, say: say || label });
  const action = (label, act) => ({ label, act });

  let queue = Promise.resolve();
  function bot(text, chips, cls) {
    queue = queue.then(() => new Promise(res => {
      const t = document.createElement('div'); t.className = 'msg bot';
      t.innerHTML = '<span class="typing" aria-label="Sprig is typing"><i></i><i></i><i></i></span>';
      el.log.append(t); el.log.scrollTop = el.log.scrollHeight;
      el.wrap.classList.add('talking');
      const delay = reduced ? 0 : Math.min(1100, 350 + text.length * 4);
      setTimeout(() => {
        t.remove(); add('bot', text, cls); setChips(chips || []);
        requestAnimationFrame(() => { el.log.scrollTop = el.log.scrollHeight; });
        el.wrap.classList.remove('talking'); res();
      }, delay);
    }));
    return queue;
  }

  function send(text) {
    text = String(text || '').trim(); if (!text) return;
    add('user', text); setChips([]);
    let r;
    try { r = respond(text); } catch (e) { console.error(e); r = { text: "Hmm, I got tangled up there. Could you say that another way?" }; }
    bot(r.text, r.chips, r.cls);
  }
  el.form.addEventListener('submit', e => { e.preventDefault(); const v = el.input.value; el.input.value = ''; send(v); });

  /* ---------------- Understanding ---------------- */
  const WORDNUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, couple: 2, pair: 2 };
  const NUM = '(\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|couple of|pair of)';
  const toNum = w => { w = w.replace(/ of$/, ''); return /^\d+$/.test(w) ? +w : WORDNUM[w]; };
  const ROLES = {
    adults: 'adults?|grown[- ]?ups?|parents?|people|persons?',
    seniors: 'seniors?|grandparents?|grandmas?|grandpas?|elderly|older adults?',
    kids: 'kids?|children|child|teens?|teenagers?|toddlers?',
    infants: 'infants?|bab(?:y|ies)|newborns?',
    dogs: 'dogs?|pupp(?:y|ies)',
    cats: 'cats?|kittens?'
  };
  const HAZ = {
    outage: /\b(power|outage|blackout|electricity)\b/,
    storm: /\b(winter|snow|blizzard|ice storm|freez\w*)\b/,
    hurricane: /\b(hurricanes?|flood\w*|typhoon|cyclone|tropical storm)\b/,
    quake: /\b(earthquakes?|quakes?|seismic)\b/,
    fire: /\b(wild ?fires?|fires?|smoke)\b/,
    heat: /\b(heat ?waves?|extreme heat|heat|hot weather)\b/
  };
  const HAZ_NAME = { outage: 'power outages', storm: 'winter storms', hurricane: 'hurricanes & floods', quake: 'earthquakes', fire: 'wildfires', heat: 'extreme heat' };
  const NEEDS = {
    meds: /\b(medications?|medicines?|prescriptions?|insulin|pills)\b/,
    device: /\b(oxygen|cpap|dialysis|medical device|ventilator|nebuli[sz]er)\b/,
    mobility: /\b(wheelchair|walker|mobility|cane)\b/,
    allergy: /\b(allerg\w*|epi ?pen|epinephrine)\b/,
    glasses: /\b(glasses|hearing aids?|contacts lenses|contact lenses)\b/
  };
  const NEED_NAME = { meds: 'daily medication', device: 'a powered medical device', mobility: 'a mobility aid', allergy: 'food allergies', glasses: 'glasses / hearing aids' };
  const TIPS = {
    quake: 'During shaking: **Drop, Cover, and Hold On** — get under a sturdy table, away from windows. Don\'t run outside.\nAfter: expect aftershocks, check for injuries, and only shut off gas if you smell it or hear a hiss.\nNow: strap the water heater and tall furniture to the wall — it prevents the most common injuries.',
    fire: 'Keep a **go-bag by the door** so you can leave in minutes, and leave as soon as officials tell you to — earlier is safer.\nWear an **N95** in smoke, keep windows and doors closed, and clear leaves and debris within 5 feet of your house.',
    hurricane: 'Know your **evacuation zone** and route before the season starts, and follow evacuation orders.\nNever walk or drive through floodwater — **turn around, don\'t drown**. Keep documents in a waterproof bag and your gas tank above half.',
    storm: 'Never run a generator, grill or camp stove indoors — **carbon monoxide** is the biggest winter-outage killer. Use a battery CO alarm.\nDress in layers, close off unused rooms, and let faucets drip to keep pipes from freezing.',
    heat: 'Drink water before you\'re thirsty, stay in the coolest room, and know your nearest **cooling center**.\nNever leave kids or pets in a parked car, and check on older neighbors. Heat exhaustion signs: heavy sweating, dizziness, nausea.',
    outage: 'Keep the fridge and freezer closed: food stays cold about **4 hours** in a closed fridge and about 48 hours in a full freezer.\nUnplug electronics to avoid surges, use flashlights instead of candles, and run generators **outdoors, far from windows**.'
  };

  let lastSnapshot = null;
  const snapshot = () => { lastSnapshot = Haven.state.profile; };
  const undoChip = () => action('Undo', () => {
    if (!lastSnapshot) return;
    Haven.restoreProfile(lastSnapshot); lastSnapshot = null;
    add('user', 'Undo'); bot('Done — I put everything back the way it was.', defaultChips());
  });
  const go = (sel, block = 'start') => { const t = $(sel); if (t) t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block }); };
  const people = p => p.adults + p.seniors + p.kids + p.infants;
  const plural = (n, w, ws = w + 's') => `${n} ${n === 1 ? w : ws}`;
  function describe(p) {
    const parts = [];
    if (p.adults) parts.push(plural(p.adults, 'adult'));
    if (p.seniors) parts.push(plural(p.seniors, 'senior'));
    if (p.kids) parts.push(plural(p.kids, 'child', 'children'));
    if (p.infants) parts.push(plural(p.infants, 'infant'));
    if (p.dogs) parts.push(plural(p.dogs, 'dog'));
    if (p.cats) parts.push(plural(p.cats, 'cat'));
    return parts.join(', ') || 'nobody yet';
  }
  function defaultChips() {
    const d = Haven.compute(), c = [];
    if (d.todo.length) c.push(chip('What should I do first?'));
    c.push(chip('How much water?'), chip('How long would we last?'));
    if (!d.profile.hazards.length) c.push(chip('What hazards should I pick?'));
    else c.push(chip('Open my checklist'));
    return c.slice(0, 4);
  }

  function respond(raw) {
    const q = ' ' + raw.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ') + ' ';
    const d0 = Haven.compute();
    const isQuestion = /\?|\b(what|how|why|when|should|do i|tips|during|after|before|safe|explain|tell me)\b/.test(q);

    // 0. Real emergencies come first
    if (/\b(911|112|999|emergency right now|happening now|trapped|injured|bleeding|can't breathe|cannot breathe|chest pain|unconscious|house is on fire|smell gas)\b/.test(q)) {
      return { cls: 'urgent', text: '**If anyone is in danger right now, call your local emergency number immediately** (911 in the US).\nIf you smell gas, leave the building first, then call from outside. I\'m only a planning helper — I can\'t contact anyone for you.', chips: [] };
    }

    // 1. Small talk
    if (/^\s*(hi|hey|hello|hiya|yo|good (morning|afternoon|evening))\b/.test(q) && q.trim().split(' ').length <= 4)
      return { text: `Hello! 🌿 Your plan is **${d0.pct}% ready**. Want me to tell you what to tackle first?`, chips: defaultChips() };
    if (/\b(thanks|thank you|thx|ty|cheers)\b/.test(q)) return { text: 'Anytime! Little steps add up — every item you check off counts. 🌱', chips: defaultChips() };
    if (/\b(who are you|what are you|your name|are you (an? )?ai|are you real)\b/.test(q))
      return { text: 'I\'m **Sprig**, a small helper painted in watercolor. I\'m not a cloud AI — I run entirely in your browser, so I work offline and never send anything anywhere. I know Haven inside out: your household, hazards, supplies and plan.', chips: defaultChips() };
    if (/\b(help|what can you do|commands|how do you work)\b/.test(q) && !/\bhelp me (with|plan|prepare)\b/.test(q))
      return { text: 'I can:\n• **Set up your household** — "we\'re 2 adults, a baby and a dog"\n• **Add hazards & needs** — "we get wildfires", "mom takes insulin"\n• **Answer** — water, food, readiness, runway, what to do first\n• **Give safety tips** — "what do I do in an earthquake?"\n• **Do things** — start the demo, switch day/night, share, print', chips: [chip('We\'re 2 adults and 2 kids'), chip('What do I do in a hurricane?'), chip('Start the demo')] };

    // 2. Theme
    if (/\b(night|dark)( mode| theme)?\b/.test(q) && /\b(mode|theme|switch|turn|make|go|use|enable|on)\b/.test(q) || /^\s*(night|dark)( mode)?\s*$/.test(q)) {
      window.HavenTheme.set('dark'); return { text: 'Lanterns lit 🌙 — night mode is on. It\'s easier on the eyes when the power\'s out and you\'re on a phone.', chips: [chip('Back to day mode'), ...defaultChips().slice(0, 2)] };
    }
    if (/\b(day|light)( mode| theme)\b/.test(q) || /^\s*(day|light)\s*$/.test(q)) {
      window.HavenTheme.set('light'); return { text: 'Morning paper ☀️ — day mode is on.', chips: defaultChips() };
    }

    // 3. Demo / actions
    if (/\b(demo|walkthrough|tour|show me how)\b/.test(q)) {
      setTimeout(() => { close(); Haven.startDemo(); }, 900);
      return { text: 'Starting the guided demo now — sit back! Your own plan is restored when it ends.' };
    }
    if (/\bprint\b/.test(q)) { setTimeout(() => $('#print').click(), 600); return { text: 'Opening the print view — the planner and checklist print cleanly on paper. 🖨️', chips: defaultChips() }; }
    if (/\b(share|send (it|this|my plan)|link)\b/.test(q)) { $('#share').click(); return { text: 'I copied a share link to your clipboard. It only contains your household profile — no names or plan details.', chips: defaultChips() }; }
    if (/\b(remind|reminder|calendar|refresh|expire|how often)\b/.test(q)) {
      return { text: 'Review your kit about **every 6 months** — check water, food and medication dates and recharge power banks.', chips: [action('Add a 6-month reminder', () => { $('#ics').click(); add('user', 'Add a 6-month reminder'); bot('Downloaded! Open the file to add a repeating reminder to your calendar. 📅', defaultChips()); }), ...defaultChips().slice(0, 2)] };
    }
    if (/\b(read (it )?aloud|read to me|speak)\b/.test(q)) { $('#speak').click(); return { text: 'Reading the items you still need aloud. Say "stop" or press the button again to stop.', chips: [action('Stop reading', () => { speechSynthesis?.cancel(); $('#speak').textContent = 'Read aloud'; })] }; }
    if (/^\s*stop\s*$/.test(q)) { window.speechSynthesis?.cancel(); return { text: 'Stopped.', chips: defaultChips() }; }
    if (/\b(reset|clear|start over|delete my)\b/.test(q)) return { text: 'To wipe everything, use the **Reset** button in the readiness card — it asks you to confirm first, since it can\'t be undone.', chips: [action('Show me', () => { close(); go('.summary', 'center'); })] };

    // 4. Household changes
    const patch = {};
    for (const [k, words] of Object.entries(ROLES)) {
      const re = new RegExp(`\\b${NUM}\\s+(?:(?:little|young|small|older|elderly|teenage|adult)\\s+)?(?:${words})\\b`, 'g');
      let m, sum = 0, hit = false;
      while ((m = re.exec(q))) { const n = toNum(m[1]); if (n != null) { sum += n; hit = true; } }
      if (hit) patch[k] = sum;
    }
    if ('adults' in patch && /\b(people|persons?)\b/.test(q) && Object.keys(patch).length > 1) delete patch.adults;
    let fam = q.match(new RegExp(`\\bfamily of ${NUM}\\b`)); if (fam) { const n = toNum(fam[1]); if (n) { const others = (patch.kids || 0) + (patch.infants || 0) + (patch.seniors || 0); patch.adults = Math.max(1, n - others); } }
    if (/\b(i live alone|just me|only me|by myself)\b/.test(q)) Object.assign(patch, { adults: 1, kids: 0, infants: 0, seniors: 0 });
    if (/\b(no|zero) (pets|animals)\b/.test(q)) Object.assign(patch, { dogs: 0, cats: 0 });
    if (/\b(no|zero) (kids|children)\b/.test(q)) patch.kids = 0;
    // "me and my wife" style
    if (!('adults' in patch) && /\b(me and my|my (wife|husband|partner|spouse) and (i|me))\b/.test(q) && /\b(wife|husband|partner|spouse|roommate|girlfriend|boyfriend)\b/.test(q)) patch.adults = 2;

    // days
    let days = null;
    const dm = q.match(new RegExp(`\\b${NUM}\\s*(-\\s*)?(day|week)s?\\b`));
    if (dm && !/\bhow many days\b/.test(q)) { const n = toNum(dm[1]); if (n) days = dm[3] === 'week' ? n * 7 : n; }
    else if (/\b(a|one) week\b/.test(q)) days = 7;
    else if (/\b(two weeks|fortnight)\b/.test(q)) days = 14;
    if (days != null) patch.days = Math.min(14, Math.max(3, days));

    // hazards & needs
    const negate = /\b(remove|don't|do not|no longer|not|never|without|drop|delete|uncheck)\b/.test(q);
    const hazHits = Object.keys(HAZ).filter(k => HAZ[k].test(q));
    const needHits = Object.keys(NEEDS).filter(k => NEEDS[k].test(q));
    const wantsTips = isQuestion && hazHits.length && !/\b(add|we live|live in|we get|we have|prone|risk|include|prepare for|plan for|area)\b/.test(q);

    const changed = Object.keys(patch).length > 0;
    const addHaz = !wantsTips ? hazHits : [];
    const addNeeds = (!isQuestion || /\b(has|have|takes|uses|need|needs|add|on)\b/.test(q)) ? needHits : [];

    if (changed || addHaz.length || addNeeds.length) {
      snapshot();
      const before = Haven.compute();
      if (changed) Haven.setProfile(patch);
      addHaz.forEach(h => Haven.setFlag('hazards', h, !negate));
      addNeeds.forEach(n => Haven.setFlag('needs', n, !negate));
      const d = Haven.compute(); const p = d.profile;
      const bits = [];
      if (changed && Object.keys(patch).some(k => k !== 'days')) bits.push(`Your household is now **${describe(p)}**.`);
      if ('days' in patch) bits.push(`Planning for **${p.days} days**${days != null && days !== p.days ? ` (Haven covers 3–14)` : ''}.`);
      if (addHaz.length) bits.push(`${negate ? 'Removed' : 'Added'} **${addHaz.map(h => HAZ_NAME[h]).join(' and ')}**${negate ? '.' : ' — your checklist has new items for that.'}`);
      if (addNeeds.length) bits.push(`${negate ? 'Removed' : 'Added'} **${addNeeds.map(n => NEED_NAME[n]).join(' and ')}**.`);
      bits.push(`That's **${d.waterGal} gallons of water** and **${d.meals} meals**${d.waterGal !== before.waterGal ? ` (was ${before.waterGal} gal)` : ''}.`);
      happy();
      const ch = [undoChip(), chip('What should I do first?')];
      if (addHaz.length === 1 && !negate) ch.splice(1, 0, chip(`Tips for ${HAZ_NAME[addHaz[0]]}`, `What should I do during ${HAZ_NAME[addHaz[0]]}?`));
      else ch.push(chip('Open my checklist'));
      return { text: bits.join('\n'), chips: ch };
    }

    // 5. Hazard tips
    if (hazHits.length) {
      const h = hazHits[0], on = d0.profile.hazards.includes(h);
      return { text: TIPS[h], chips: [on ? chip('Open my checklist') : action(`Add ${HAZ_NAME[h]} to my plan`, () => send(`Add ${HAZ_NAME[h]}`)), ...hazHits.slice(1, 2).map(x => chip(`Tips for ${HAZ_NAME[x]}`, `What do I do during ${HAZ_NAME[x]}?`)), chip('What should I do first?')] };
    }
    if (/\b(which|what) (hazards?|risks?|disasters?)\b|\bwhat (could|might) happen\b/.test(q)) {
      return { text: 'Pick the ones that realistically affect where you live. A good rule: **power outages** happen almost everywhere; add **earthquakes** near fault lines, **wildfires** in dry or wooded areas, **hurricanes & floods** on coasts and rivers, **winter storms** where it snows, and **extreme heat** where summers spike. Your local emergency management office lists your area\'s top risks.', chips: [chip('Add power outages'), chip('We get wildfires'), chip('We live in earthquake country')] };
    }

    // 6. Questions about the plan
    const p = d0.profile, n = Math.max(1, people(p));
    if (/\b(water|gallons?|drink|hydrat\w*)\b/.test(q)) {
      const extras = [];
      if (p.dogs || p.cats) extras.push('your pets');
      if (p.hazards.includes('heat')) extras.push('extra for extreme heat');
      return { text: `For **${describe(p)}** over **${p.days} days**, store **${d0.waterGal} gallons** of water.\nThat's about 1 gallon per person per day${extras.length ? `, plus ${extras.join(' and ')}` : ''}. Keep it in sealed containers, away from sunlight.`, chips: [chip('How long would we last?'), chip('Plan for 2 weeks'), chip('What about food?')] };
    }
    if (/\b(food|meals?|eat|snacks?|calories|canned)\b/.test(q)) {
      return { text: `You'll want **${d0.meals} meals** — three a day for everyone eating solid food over ${p.days} days.\nThink canned beans and fish, peanut butter, protein bars, dried fruit and crackers. Don't forget a **manual can opener**!${p.infants ? `\nFor the baby: **${p.infants * p.days * 8} feedings** — ready-to-feed formula needs no clean water.` : ''}`, chips: [chip('How long would we last?'), chip('What should I do first?')] };
    }
    if (/\b(first aid|first-aid|medical kit)\b/.test(q)) return { text: 'A basic **first-aid kit**: bandages, gauze, tape, antiseptic wipes, gloves, scissors, tweezers, pain relievers and any personal meds. A short first-aid class is one of the best preparedness investments you can make.', chips: defaultChips() };
    if (/\b(runway|how long|last|survive|enough)\b/.test(q)) {
      const hw = d0.have.water, hm = d0.have.meals;
      if (!hw && !hm) return { text: 'Tell me what you already have in **Your runway** — gallons of water and meals on hand — and I\'ll show how many days that covers.', chips: [action('Take me there', () => { close(); go('#runway', 'center'); setTimeout(() => $('#haveWater').focus({ preventScroll: true }), 500); })] };
      const rd = Math.floor(d0.runDays * 10) / 10;
      return { text: `With ${hw} gal of water and ${hm} meals, you'd last about **${isFinite(rd) ? rd : p.days} days** — ${rd >= p.days ? `you're covered for your ${p.days}-day goal. 🎉` : `short of your ${p.days}-day goal. ${$('#runMsg').textContent}`}`, chips: defaultChips() };
    }
    if (/\b(first|next|priority|priorities|start|begin|todo|to do|missing|left|need to buy|shopping)\b/.test(q)) {
      if (!d0.todo.length) return { text: 'Everything is checked off — you\'re ready! 🎉 Review your kit every 6 months.', chips: [chip('Add a reminder', 'remind me')] };
      const top = d0.todo.slice(0, 3).map((it, i) => `${i + 1}. **${it.t}** — ${it.q}`).join('\n');
      return { text: `Here's where I'd start:\n${top}\n\nYou have ${d0.todo.length} item${d0.todo.length === 1 ? '' : 's'} left in total.`, chips: [chip('Open my checklist'), chip('How much water?')] };
    }
    if (/\b(ready|readiness|score|progress|percent|how am i doing|how are we doing)\b/.test(q)) {
      const msg = d0.pct === 100 ? 'You\'re fully ready — wonderful! 🎉' : d0.pct >= 60 ? 'Great progress — you\'re well on your way.' : d0.pct > 0 ? 'A solid start. Water and food first, then light and comms.' : 'Nothing checked yet — let\'s change that together!';
      return { text: `You're **${d0.pct}% ready** — ${d0.done} of ${d0.total} items gathered.\n${msg}`, chips: defaultChips() };
    }
    if (/\b(go ?bag|bug ?out|grab bag)\b/.test(q)) return { text: 'A **go-bag** is a backpack packed and ready by the door, so you can leave in minutes: water, snacks, flashlight, first-aid kit, meds, copies of documents, cash, phone charger, a change of clothes and a whistle. One per person.', chips: defaultChips() };
    if (/\b(pets?|dogs?|cats?)\b/.test(q)) return { text: 'For pets: store food for a few extra days, keep a carrier or leash, collar tags and a **recent photo**, plus vaccination records. Many shelters don\'t accept pets — find pet-friendly hotels or friends along your evacuation route now.', chips: [chip('We have a dog'), chip('We have a cat')] };
    if (/\b(offline|internet|wifi|install|app)\b/.test(q)) return { text: 'Haven works **offline** once it\'s loaded — you can also install it to your home screen from your browser\'s menu. I come along too, since I run on your device.', chips: defaultChips() };
    if (/\b(privacy|private|data|track\w*|account|store|stored|saved)\b/.test(q)) return { text: 'Everything — your household, checklist, plan, and this chat — stays in **this browser only**. No accounts, servers or tracking.', chips: defaultChips() };
    if (/\b(checklist|list|items)\b/.test(q)) { close(); go('#checklist'); return { text: 'Here\'s your checklist — tap items as you gather them.', chips: defaultChips() }; }
    if (/\b(family plan|meeting (spot|place)|contact|evacuat\w*|route)\b/.test(q)) { close(); go('#plan'); return { text: 'Opened your family plan. Start with an **out-of-area contact** — texts often get through when local lines are jammed.', chips: defaultChips() }; }
    if (/\b(household|planner|settings)\b/.test(q)) { close(); go('#planner'); return { text: 'Here\'s your household — or just tell me, like "2 adults and a cat".', chips: defaultChips() }; }

    return { text: 'I\'m a small on-device helper, so I may have missed that. 🌱 I\'m best with your household, hazards, supplies and safety tips. Try one of these:', chips: [chip('We\'re 2 adults and a baby'), chip('How much water?'), chip('What do I do in a wildfire?'), chip('What can you do?')] };
  }

  /* ---------------- Reactions to the planner ---------------- */
  let lastPct = Haven.compute().pct;
  document.addEventListener('haven:update', e => {
    const { pct, demo } = e.detail;
    if (!demo && pct === 100 && lastPct < 100) { nudge('Every item is checked — you\'re ready! 🎉 Review your kit in 6 months.'); }
    else if (!demo && pct >= 50 && lastPct < 50) { nudge('Halfway there! 🌿 Keep going.', 5000); }
    lastPct = pct;
  });

  // Friendly hello once per session
  let seen = false; try { seen = sessionStorage.getItem('sprig.hi') === '1'; } catch {}
  if (!seen) setTimeout(() => {
    nudge('Hi, I\'m Sprig! 🌱 Tell me who lives with you and I\'ll size your plan.');
    try { sessionStorage.setItem('sprig.hi', '1'); } catch {}
  }, 3800);

  window.Sprig = { open, close, nudge, send };
})();
