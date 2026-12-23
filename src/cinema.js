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
   A drone with two slightly detuned low voices (their beating is the buzz) and a breath of filtered noise. It swells into the jump, sinks as
   the stars slow, and is silent once the page has settled. Browsers only allow sound after a tap: signing in always has one; a plain
   reopen is silent unless the browser lets it play or the person taps during the jump. Never starts late, over the page.
   Settings → Intro sound turns it off. */
const HUM = {ctx: null, g: null, live: false, jumped: false, t: 0,
  on(){ return store.get("introSnd", true) !== false; },
  // the whole graph, for any audio context. jump(t): full speed, land(t, len): sink to silence over len seconds
  graph(c, at){
    const out = c.createGain(), low = c.createBiquadFilter(), air = c.createGain(), bp = c.createBiquadFilter(), lfo = c.createOscillator(), depth = c.createGain(), buzz = c.createGain(), main = c.createGain(); main.gain.value = .42; main.connect(c.destination);   // quiet: it sits under the room
    out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(.2, at + 1.6);
    low.type = "lowpass"; low.Q.value = 1.2; low.frequency.setValueAtTime(120, at); low.frequency.linearRampToValueAtTime(260, at + 1.6);
    const voices = [], v = (type, f, g, to) => { const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = f; a.gain.value = g; o.connect(a); a.connect(to); o.start(at); voices.push(o); };
    v("sine", 49, .8, low); v("sine", 58.3, .3, low); v("triangle", 98, .35, low);   // a low G with a minor third under it: the ominous part
    v("sawtooth", 98.6, .26, buzz); v("sawtooth", 97.7, .26, buzz); v("sawtooth", 147.4, .1, buzz); v("sawtooth", 196.6, .12, buzz);   // the upper two carry it on phone speakers
    lfo.frequency.value = 5.2; depth.gain.value = .22; buzz.gain.value = .7; lfo.connect(depth); depth.connect(buzz.gain); lfo.start(at); voices.push(lfo); buzz.connect(low);
    const n = c.createBuffer(1, c.sampleRate*2, c.sampleRate), d = n.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1;
    const noise = c.createBufferSource(); noise.buffer = n; noise.loop = true; noise.start(at); voices.push(noise);
    bp.type = "bandpass"; bp.Q.value = .7; bp.frequency.setValueAtTime(260, at); air.gain.setValueAtTime(.05, at);
    noise.connect(bp); bp.connect(air); air.connect(out); low.connect(out); out.connect(main);
    // take over from wherever a ramp has got to
    const hold = (p, t) => { if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const x = p.value; p.cancelScheduledValues(t); p.setValueAtTime(x, t); } };
    return {out,
      jump(t){ hold(out.gain, t); out.gain.linearRampToValueAtTime(.34, t + 1); hold(low.frequency, t); low.frequency.linearRampToValueAtTime(520, t + 1.1);
        bp.frequency.setValueAtTime(260, t); bp.frequency.exponentialRampToValueAtTime(1100, t + 1.2); air.gain.setValueAtTime(.05, t); air.gain.linearRampToValueAtTime(.2, t + 1.2); },
      land(t, len){ hold(out.gain, t); out.gain.setTargetAtTime(0, t + .15, len/4); hold(low.frequency, t); low.frequency.setTargetAtTime(90, t, len/4);
        hold(bp.frequency, t); bp.frequency.setTargetAtTime(160, t, len/5); hold(air.gain, t); air.gain.setTargetAtTime(0, t, len/5);
        const s = c.createOscillator(), a = c.createGain(); s.frequency.setValueAtTime(82, t); s.frequency.exponentialRampToValueAtTime(38, t + len*.7);   // the drop out of the jump, felt more than heard
        a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(.3, t + .12); a.gain.setTargetAtTime(0, t + .3, len/6); s.connect(a); a.connect(main); s.start(t); s.stop(t + len + .5);
        for(const o of voices) o.stop(t + len + 1); }}; },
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
{ const _st = startup; startup = function(){ const r = _st.apply(this, arguments); if(INTRO.pending && INTRO.quick) HUM.start(); return r; }; }
{ const _w = warpIn; warpIn = function(){ const r = _w.apply(this, arguments); if(document.body.classList.contains("ffuhyper")){ HUM.start(); HUM.jump(); } return r; }; }
{ const _s = HYPER.set; HYPER.set = function(target){ if(target === 1 && INTRO.quick && !HUM.jumped) HUM.jump(); return _s.apply(this, arguments); }; }
{ const _p = INTRO.play; INTRO.play = function(){ HUM.land(this.quick ? 2.6 : 4);
    if(!this.quick && $("markBtn")) $("markBtn").classList.remove("flick");   // or the title flickers again the moment the docking ends
    return _p.apply(this, arguments); }; }
// Settings → Intro sound
{ const _rs = renderSettings; renderSettings = function(){ return _rs.apply(this, arguments).replace('<div class="srow"><label for="valSrc">', `<div class="srow"><label for="introSnd">Intro sound</label><input type="checkbox" id="introSnd" ${HUM.on() ? "checked" : ""}></div>` + '<div class="srow"><label for="valSrc">'); }; }
document.addEventListener("change", e => { if(e.target.id === "introSnd") store.set("introSnd", e.target.checked); });
