/* ---------- the cinematic open (Dec 23): out of black, with a low hum of deep space ----------
   Elijah: "fade in from black and give the intro a more cinematic feel, a subtle buzz/space sound just ominous in the background".
   A black screen on its own once read as a glitch to him, so the black is never still: the curtain sits between the sky and the streaks,
   the first stars move on it right away, and the sky swells up behind them once its picture is really there (it used to pop in). */
const CURTAIN = {el: null,
  drop(){ if(!CC.on || !SKY.on || store.get("introFx", "on") === "off") return; const sp = $("space"); if(!sp) return;
    const i = this.el = document.createElement("i"); i.id = "ffublack"; i.setAttribute("aria-hidden", "true"); sp.insertAdjacentElement("afterend", i);
    // no picture after 4 s (a very slow line): the page goes on without the wait
    const go = () => { clearTimeout(t); SKY.onready = null; requestAnimationFrame(() => requestAnimationFrame(() => this.lift())); }, t = setTimeout(go, 4000);
    if(SKY.ready) go(); else SKY.onready = go; },
  lift(){ const i = this.el; if(!i) return; this.el = null; i.classList.add("up"); setTimeout(() => i.remove(), 2600); }};
CURTAIN.drop();

/* The sound is made on the spot (Web Audio, nothing to download) and runs on the browser's audio thread, so it can't slow the picture.
   Dec 23, second pass (Elijah: "a little intense, more of a subtle movement type noise to go with the hyperspeed, almost like the low ominous
   hum of a docking space ship"): the buzzing voices and the tremble are gone. What's left is a soft hull hum, pure low tones drifting very
   slowly against each other, and a dark rush of air that rises with the jump and falls away as the ball docks. Much quieter too: about 9 dB down.
   Browsers only allow sound after a tap: signing in always has one; a plain reopen is silent unless the browser lets it play or the
   person taps during the jump. Never starts late, over the page. Settings → Intro sound turns it off. */
const HUM = {ctx: null, g: null, live: false, jumped: false, t: 0,
  on(){ return store.get("introSnd", true) !== false; },
  // the whole graph, for any audio context. jump(t): full speed, land(t, len): sink to silence over len seconds
  graph(c, at){
    const main = c.createGain(), out = c.createGain(), rush = c.createBiquadFilter(), dark = c.createBiquadFilter(), air = c.createGain(), pitch = c.createConstantSource(); main.gain.value = .11; main.connect(c.destination);
    const live = [pitch]; pitch.offset.setValueAtTime(-60, at); pitch.offset.linearRampToValueAtTime(0, at + 2.4); pitch.start(at);   // cents: the engine leans up to pitch, and settles down again on landing
    out.gain.setValueAtTime(0, at); out.gain.setTargetAtTime(.42, at, .9); out.connect(main);
    const v = (f, g, drift) => { const o = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), d = c.createGain(); o.frequency.value = f; a.gain.value = g; pitch.connect(o.detune);
      l.frequency.value = drift; d.gain.value = g*.3; l.connect(d); d.connect(a.gain); o.connect(a); a.connect(out); o.start(at); l.start(at); live.push(o, l); };
    v(46, .62, .19); v(69, .34, .13); v(92.4, .3, .23); v(138.4, .13, .17); v(184.6, .055, .29);   // the last two carry it on phone and laptop speakers
    // brown noise, already dark: air over the hull, not hiss
    const n = c.createBuffer(1, c.sampleRate*4, c.sampleRate), d = n.getChannelData(0), N = d.length; let y = 0; for(let i = 0; i < N; i++){ y = (y + .02*(Math.random()*2 - 1))/1.02; d[i] = y*3.5; }
    for(let i = 0, F = c.sampleRate >> 1; i < F; i++){ const k = i/F; d[i] = d[i]*k + d[N - F + i]*(1 - k); }   // the ends meet, so the loop never clicks
    const noise = c.createBufferSource(); noise.buffer = n; noise.loop = true; noise.loopEnd = 3.5; noise.start(at); live.push(noise);
    rush.type = "bandpass"; rush.Q.value = .8; rush.frequency.setValueAtTime(130, at); dark.type = "lowpass"; dark.frequency.value = 480; air.gain.setValueAtTime(0, at); air.gain.setTargetAtTime(.5, at, .8);
    noise.connect(rush); rush.connect(dark); dark.connect(air); air.connect(main);
    // take over from wherever a ramp has got to
    const hold = (p, t) => { if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const x = p.value; p.cancelScheduledValues(t); p.setValueAtTime(x, t); } };
    return {out,
      jump(t){ hold(out.gain, t); out.gain.setTargetAtTime(.6, t, .5); hold(rush.frequency, t); rush.frequency.setTargetAtTime(300, t, .55); hold(air.gain, t); air.gain.setTargetAtTime(1.15, t, .5); },
      land(t, len){ hold(out.gain, t); out.gain.setTargetAtTime(0, t + len*.18, len/5); hold(pitch.offset, t); pitch.offset.linearRampToValueAtTime(-420, t + len);   // powering down into the dock
        hold(rush.frequency, t); rush.frequency.setTargetAtTime(95, t, len/5); hold(air.gain, t); air.gain.setTargetAtTime(0, t + .1, len/5);
        for(const o of live) o.stop(t + len + 1); }}; },
  start(){
    if(!this.on() || this.live || document.hidden) return; const AC = window.AudioContext || window.webkitAudioContext; if(!AC) return;
    try{ if(navigator.audioSession) navigator.audioSession.type = "ambient"; }catch(_){ }   // iPhone: mixes with their music and obeys the silent switch
    let c; try{ c = this.ctx = new AC(); }catch(_){ return; }
    this.live = true; this.jumped = false;
    const begin = () => { if(!this.live || this.g || this.ctx !== c || c.state !== "running") return; try{ this.g = this.graph(c, c.currentTime + .03); if(this.jumped) this.g.jump(c.currentTime + .4); }catch(_){ this.close(); } };
    const wake = () => { if(this.live && !this.g) c.resume().then(begin, () => {}); };
    this.wake = wake; for(const e of this.EV) addEventListener(e, wake, {capture: true, passive: true});
    c.onstatechange = begin; begin(); wake();
    this.t = setTimeout(() => this.land(1.5), 20000); },   // never drones on if an arrival goes wrong
  EV: ["pointerup", "touchend", "click", "keydown"],
  jump(){ this.jumped = true; if(this.g) this.g.jump(this.ctx.currentTime); },
  land(len){ if(!this.live) return; clearTimeout(this.t); this.live = false; for(const e of this.EV) removeEventListener(e, this.wake, {capture: true});
    const c = this.ctx, g = this.g; this.g = this.ctx = null;
    try{ if(g) g.land(c.currentTime, len); }catch(_){ }
    setTimeout(() => { try{ c.close(); }catch(_){ } }, g ? (len + 1.2)*1000 : 0); },
  close(){ this.live = false; const c = this.ctx; this.g = this.ctx = null; clearTimeout(this.t); for(const e of this.EV) removeEventListener(e, this.wake, {capture: true}); try{ if(c) c.close(); }catch(_){ } }
};
document.addEventListener("visibilitychange", () => { if(document.hidden) HUM.close(); });
// the cues: it starts with the stars, swells at full speed and sinks as the ball arrives
{ const _st = startup; startup = function(){ const r = _st.apply(this, arguments); if(INTRO.pending && INTRO.quick){ HUM.start(); if(INTRO.jumpAt) HUM.jump(); } return r; }; }
{ const _w = warpIn; warpIn = function(){ const r = _w.apply(this, arguments); if(document.body.classList.contains("ffuhyper")){ HUM.start(); HUM.jump(); } return r; }; }
{ const _s = HYPER.set; HYPER.set = function(target){ if(target === 1 && INTRO.quick && !HUM.jumped) HUM.jump(); return _s.apply(this, arguments); }; }
{ const _p = INTRO.play; INTRO.play = function(){ HUM.land(this.quick ? 2.6 : 4);
    if(!this.quick && $("markBtn")) $("markBtn").classList.remove("flick");   // or the title flickers again the moment the docking ends
    return _p.apply(this, arguments); }; }
// Settings → Intro sound
{ const _rs = renderSettings; renderSettings = function(){ return _rs.apply(this, arguments).replace('<div class="srow"><label for="valSrc">', `<div class="srow"><label for="introSnd">Intro sound</label><input type="checkbox" id="introSnd" ${HUM.on() ? "checked" : ""}></div>` + '<div class="srow"><label for="valSrc">'); }; }
document.addEventListener("change", e => { if(e.target.id === "introSnd") store.set("introSnd", e.target.checked); });
