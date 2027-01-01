/* The opening words, in two beats. They play by themselves. The first sentence crumbles into dust that floats off, weightless, to the left.
   Only when it is gone does the second sentence surface; it crumbles by itself and floats off to the right, and the film begins as it thins out. */
const SNAPLINE = (() => {
  const box = document.getElementById("snap"), p = document.getElementById("snapline"), cv = document.getElementById("snapdust"), gl = cv.getContext("webgl", {alpha:true, premultipliedAlpha:true, antialias:false, depth:false});
  const text = [...p.querySelectorAll("span")].map(s => s.textContent);
  let dust = null, run = 0, lines = [], U = null, beat = 0, at = [];
  const VS = `precision highp float; attribute vec4 p, q; uniform vec2 W, T; uniform vec4 M; uniform vec4 G; uniform float O; varying vec4 c;   // p: home x, y and two dice; q: dice, size, colour, unused
void main(){ float a = p.z, b = p.w, e = q.x, t = M.x, em = M.y; vec2 d = p.xy - T; float r = length(d) + 1.; float s = t - r/M.z - .30*b*b, u = s/(2.3 + 1.5*e); gl_PointSize = 0.; gl_Position = vec4(9.); c = vec4(0.); if(s < 0. || u >= 1.) return;
  // weightless: it comes away slowly, keeps the speed it was given, and spreads as it goes. G.x: which way it drifts
  float go = s*s/(s + .9); vec2 w = vec2(sin(p.y*.011 + p.x*.004 + s*.55 + a*2.2), cos(p.x*.009 - s*.45 + e*2.2));
  vec2 x = p.xy + em*go*(vec2(G.x*(16. + 46.*b), -5. - 13.*a) + w*(9. + 15.*e) + 11.*vec2(cos(a*6.283), sin(a*6.283))*e);
  gl_Position = vec4(x.x/W.x*2. - 1., 1. - x.y/W.y*2., 0., 1.); gl_PointSize = q.y*(1. - .35*u)*2.3*M.w;
  float al = O*smoothstep(0., .35, s)*pow(1. - u, 1.25)*(.72 + .28*sin(s*(5. + 6.*e) + a*20.));
  c = vec4(q.z < .5 ? vec3(1.) : q.z < 1.5 ? vec3(.85, .80, 1.) : vec3(.62, .48, 1.), al); }`;
  const FS = "precision mediump float; varying vec4 c; void main(){ float r = length(gl_PointCoord - .5)*2.; float k = c.a*(1. - smoothstep(.25, 1., r)); gl_FragColor = vec4(c.rgb*k, k); }";
  const wake = () => { if(U || !gl) return; const P = gl.createProgram(); for(const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]){ const h = gl.createShader(k); gl.shaderSource(h, src); gl.compileShader(h); gl.attachShader(P, h); } gl.bindAttribLocation(P, 0, "p"); gl.bindAttribLocation(P, 1, "q"); gl.linkProgram(P); if(!gl.getProgramParameter(P, gl.LINK_STATUS)){ console.warn("FFU line", gl.getProgramInfoLog(P)); return; }
    gl.useProgram(P); U = {}; for(const n of "WTMOG") U[n] = gl.getUniformLocation(P, n); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); for(const i of [0, 1]){ gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i*16); } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); };
  p.setAttribute("aria-label", text.join(" ")); p.setAttribute("role", "text");
  const lay = () => { lines = []; p.textContent = ""; for(const t of text){ const b = document.createElement("span"), chars = []; b.className = "snl"; b.setAttribute("aria-hidden", "true"); for(const w of t.split(" ")){ const o = document.createElement("span"); o.className = "snw"; for(const c of w){ const i = document.createElement("i"); i.textContent = c; o.append(i); chars.push(i); } b.append(o, " "); } p.append(b); lines.push({b, chars}); } };
  // read the letters' own pixels ahead of time, so neither exit costs anything
  const prep = () => { if(beat !== 1) return; const S = 2, st = getComputedStyle(p), fs = parseFloat(st.fontSize), all = [], got = [];
    for(const L of lines){ const r = L.b.getBoundingClientRect(), c = document.createElement("canvas"); c.width = Math.ceil(r.width*S); c.height = Math.ceil(r.height*S); if(!c.width || !c.height) return;
      const q = c.getContext("2d", {willReadFrequently:true}); q.scale(S, S); q.font = `${st.fontWeight} ${fs}px ${st.fontFamily}`; q.fillStyle = "#fff"; const up = q.measureText("H").fontBoundingBoxAscent;
      for(const i of L.chars){ const b = i.getBoundingClientRect(); q.fillText(i.textContent.toUpperCase(), b.left - r.left, b.top - r.top + up); }
      const d = q.getImageData(0, 0, c.width, c.height).data, on = []; for(let y = 0; y < c.height; y++) for(let x = 0; x < c.width; x++) if(d[(y*c.width + x)*4 + 3] > 110) on.push(x, y);
      const n = Math.min(6500, on.length/2/S/S*1.1|0); got.push([all.length/8, n]);
      for(let k = 0; k < n; k++){ const j = (Math.floor((k + Math.random())*(on.length/2)/n)|0)*2, a = Math.random(); all.push(r.left + (on[j] + Math.random())/S, r.top + (on[j+1] + Math.random())/S, Math.random(), Math.random(), Math.random(), Math.random() < .04 ? 2 : .8 + .5*Math.random(), a < .35 ? 0 : a < .75 ? 1 : 2, 0); } }
    wake(); if(!U) return; gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(all), gl.STATIC_DRAW); dust = got; };
  const reset = show => { cancelAnimationFrame(run); beat = 0; dust = null; cv.hidden = true; lay(); p.hidden = !show; };
  // film: called once, once the second sentence is coming apart
  async function go(film){
    beat = 1; const me = lines; try{ await Promise.race([document.fonts.load("300 30px Jost"), new Promise(r => setTimeout(r, 2500))]); }catch(_){ } if(me !== lines || beat !== 1) return;
    let w, h, D, V, em; const size = () => { w = innerWidth; h = innerHeight; D = Math.min(devicePixelRatio || 1, 2); V = Math.max(420, w*.5); em = Math.min(1, parseFloat(getComputedStyle(p).fontSize)/34 + .12); cv.width = w*D; cv.height = h*D; cv.hidden = false; };
    size();
    // one sentence comes loose, letter by letter, as the ripple reaches it
    const loose = (k, x, y) => { const L = lines[k], o = +getComputedStyle(L.b).opacity; L.b.style.opacity = o; L.b.style.animation = "none"; let far = 0;
      for(const i of L.chars){ const b = i.getBoundingClientRect(), d = Math.hypot(b.left + b.width/2 - x, b.top + b.height/2 - y)/V; far = Math.max(far, d); i.style.transition = `opacity .8s ease ${(d + .04).toFixed(3)}s`; i.style.opacity = 0; } return {k, x, y, o, t0:performance.now(), end:far + .3 + (k ? 3.8 : 3.1)}; };
    const draw = (e, t) => { if(!U || !dust) return; const [at, n] = dust[e.k], left = e.k === 0; gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U.W, w, h); gl.uniform2f(U.T, e.x, e.y); gl.uniform4f(U.G, left ? -1 : 1, 0, 0, 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform4f(U.M, t, em, V, D); gl.uniform1f(U.O, e.o*.95); gl.drawArrays(gl.POINTS, at, n); };
    let e = null, k = 0, said = 0, rolled = false, ww = w, hh = h;
    const HOLD = [4000, 2700];   // from the first glimmer of a sentence to the moment it lets go
    const tick = now => { if(innerWidth !== ww || innerHeight !== hh){ ww = innerWidth; hh = innerHeight; size(); }
      if(e){ const t = (now - e.t0)/1000; if(k && !rolled && t > 1.6){ rolled = true; film(); }
        if(t < e.end) draw(e, t); else { e = null; if(U) gl.clear(gl.COLOR_BUFFER_BIT); if(k){ beat = 0; cv.hidden = true; p.hidden = true; return; } k = 1; said = 0; } }
      else if(!said){ said = now; lines[k].b.classList.add("on"); at[k] = now/1000; if(!k) setTimeout(prep, 60); }
      else if(now - said > HOLD[k]){ if(!dust) prep(); const b = lines[k].b.getBoundingClientRect(); if(k) beat = 2; e = k ? loose(1, b.right, b.top + b.height/2) : loose(0, b.left + b.width/2, b.bottom + 90); }
      run = requestAnimationFrame(tick); };
    run = requestAnimationFrame(tick);
  }
  let rz = 0; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(prep, 150); });
  return {reset, go, stop: () => { cancelAnimationFrame(run); beat = 0; }, get ready(){ return dust ? dust.map(d => d[1]).join("+") : 0; }, get beat(){ return beat; }, at: () => at.map(x => +x.toFixed(1))};
})();
