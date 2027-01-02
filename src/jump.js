/* ---------- the sign-in jump, in the intro film's quality (Jan 1) ----------
   Elijah: keep the original jump's direction and feel; the star cluster football collapses inwards first, then the camera flies into it
   and that is the start of the hyperspeed, and the quality and look match the intro film. So the path is the one in intro.js: one fixed vanishing point, white, lilac and ice
   streaks flying out of it, then the ball flies from that point into its seat and the page docks around it.
   What changes: the ball's own stars fall into a point of light (orb6Frame reads JUMP.fall), and the streaks are drawn by the graphics
   chip: long, tapered, at many depths, with a little of the film's gas rushing past. Same worker thread, nothing to download.
   Coming back keeps its short jump. Without WebGL the old drawing still plays. */
function JUMP_CORE(post){
  let gl = null, cvs = null, W = 0, H = 0, D = 1, cx = 0, cy = 0, bx = 0, by = 0, bR = 90, maxR = 0, run = false, T0 = 0, last = 0, trav = 0, warp = 0, target = 1, decay = 1.5, COL = .95, P = {}, nS = 0, nF = 0, nB = 0, ln = 0, rate = 0, B0 = .06, ZT = 1.15, css = 0, slow = 0, OUT = -1, w1 = 1;
  const tick = typeof requestAnimationFrame === "function" ? f => requestAnimationFrame(f) : f => setTimeout(() => f(performance.now()), 16);
  const cl = x => Math.max(0, Math.min(1, x)), sm = (x, a, b) => { x = cl((x - a)/(b - a)); return x*x*(3 - 2*x); };
  let sd = 20270101; const rnd = () => { sd = sd + 0x6D2B79F5 | 0; let q = Math.imul(sd ^ sd >>> 15, 1 | sd); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0)/4294967296; };
  const PRE = "precision highp float; uniform vec2 W, V; uniform float D, R;";
  const prog = (vs, fs, at) => { const p = gl.createProgram(); for(const [k, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]){ const h = gl.createShader(k); gl.shaderSource(h, PRE + s); gl.compileShader(h); gl.attachShader(p, h); }
    at.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if(!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || "link");
    const u = {}; for(let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++){ const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return {p, u}; };
  const buf = a => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); return b; };
  // the gas: one small tile of soft noise, in two layers
  const noise = () => { const N = 128, out = new Uint8Array(N*N*4); for(let k = 0; k < 2; k++){ const f = new Float32Array(N*N); let amp = 1, tot = 0;
      for(let c = 4; c <= 32; c *= 2){ const g = Array.from({length: c*c}, rnd), s = c/N; for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){ const X = x*s, Y = y*s, i = X|0, j = Y|0, a = X - i, b = Y - j, u = a*a*(3 - 2*a), v = b*b*(3 - 2*b), G = (p, q) => g[(q % c)*c + p % c];
          f[y*N + x] += amp*((G(i, j)*(1 - u) + G(i+1, j)*u)*(1 - v) + (G(i, j+1)*(1 - u) + G(i+1, j+1)*u)*v); } tot += amp; amp *= .55; } for(let i = 0; i < N*N; i++) out[i*4 + k] = f[i]/tot*255; }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, out); for(const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  function init(m){
    const cv = cvs = m.cv; W = m.W; H = m.H; D = m.dpr; cx = m.cx; cy = m.cy; cv.width = Math.round(W*D); cv.height = Math.round(H*D); T0 = m.t0; COL = m.col; css = m.css; bx = m.ball.x; by = m.ball.y; bR = m.ball.R;
    gl = cv.getContext("webgl", {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance"}); if(!gl) throw Error("no webgl");
    maxR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy))*1.05; gl.viewport(0, 0, cv.width, cv.height); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    P.sky = prog("attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }", `uniform sampler2D N; uniform vec4 A, B;   // A: how dark the sky behind gets, jump strength, travel. B: the point of light, its size, the burst
void main(){ vec2 d = vec2(gl_FragCoord.x, gl_FragCoord.y)/D; d.y = W.y - d.y; d -= V; float l = length(d), r = l/R, an = atan(d.y, d.x)/6.28318, lg = log(r + .02); vec3 c = vec3(0.);
  if(A.y > .004){ float n1 = texture2D(N, vec2(an*3., lg*.16 - A.z*.20)).r, n2 = texture2D(N, vec2(an*7. + .3, lg*.10 - A.z*.34)).g, g = smoothstep(.42, .86, n1*.6 + n2*.5)*smoothstep(.04, .45, r);
    c += mix(vec3(.26, .15, .80), vec3(.72, .32, .88), smoothstep(.35, .7, n2))*g*.42*A.y;
    c += (vec3(.40, .33, .92)*.34*exp(-r*r*22.) + vec3(.20, .14, .62)*.30*exp(-r*r*4.5) + vec3(.05, .16, .24)*.22*exp(-pow((r - .42)*3.6, 2.)))*A.y; }
  float s = B.y; c += vec3(1., .97, 1.)*B.x*exp(-l*l/(s*s)) + vec3(.58, .44, 1.)*B.x*.50*exp(-l/(s*3.2)) + vec3(.72, .62, 1.)*B.x*.55*exp(-abs(d.y)/1.1)*exp(-abs(d.x)/(s*9.));
  c += vec3(.44, .32, .98)*B.z*exp(-r*r*7.);
  float di = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453) - .5)/255.; gl_FragColor = vec4(c + vec3(.006, .005, .020)*A.x + di*step(.004, A.x), A.x); }`, ["a"]);
    P.star = prog(`attribute vec4 a; attribute vec2 b; uniform vec4 A; uniform vec2 S; varying vec4 c; varying vec2 q; varying float h;   // a: direction, place along the run, depth, dice. A: travel, strength, collapse (under 0: the jump), light
void main(){ float r1, r0, w, f, an = a.x; vec2 O = V;
  if(A.z < 0.){ float p = fract(a.y + A.x*(.72 + .56*a.z)), rn = 5. + 26.*a.w; r1 = rn*exp(p*log(R*1.25/rn)); r0 = r1*(1. - min(.90, (.50 + .42*a.z)*A.y*1.06 + .002));
    float e = r1/R; w = (.34 + 1.05*a.z*a.z)*(.55 + 1.9*min(e, 1.1)); f = smoothstep(0., .16, e)*(.30 + .70*a.z)*smoothstep(0., .05, p); }
  else { float u = clamp(A.z*1.15 - .15*a.w, 0., 1.), v = min(1., u + .025 + .05*u), B0 = S.x*(1.2 + 4.6*a.y*a.y); r1 = B0*(1. - pow(v, 2.6)); r0 = B0*(1. - pow(u, 2.6)); float k = r1; r1 = r0; r0 = k; an += .55*pow(u, 2.); O = V + vec2(0., S.y); w = .45 + .55*a.z; f = smoothstep(.02, .3, u)*smoothstep(1., .93, u)*(.25 + .55*a.z); }
  vec2 u2 = vec2(cos(an), sin(an)); float len = r1 - r0; vec2 P = O + u2*(b.x > 0. ? r1 + w : r0 - w) + vec2(-u2.y, u2.x)*b.y*w; gl_Position = vec4(P.x/W.x*2. - 1., 1. - P.y/W.y*2., 0., 1.); q = b; h = w/(len + 2.*w);
  float k = fract(a.w*7.3); c = vec4(k < .50 ? vec3(1., .99, 1.) : k < .76 ? vec3(.79, .72, 1.) : k < .93 ? vec3(.58, .92, .98) : vec3(.66, .50, 1.), f*A.w); }`,
      `varying vec4 c; varying vec2 q; varying float h; void main(){ float s = q.x*.5 + .5, e = smoothstep(1., .15, abs(q.y)), f = h > .42 ? smoothstep(1., .1, length(q)) : e*(.10*s + .90*s*s)*smoothstep(1., 1. - h*1.6, s); float k = c.a*f; gl_FragColor = vec4(c.rgb*k, 0.); }`, ["a", "b"]);
    // the football's own stars, handed over by the page: they fall into a small bright core, and then the camera flies into that core and they open up around it
    P.ball = prog(`attribute vec4 a, c; attribute vec2 b; uniform vec4 A; uniform vec2 S; uniform float G; varying vec4 k; varying vec2 q; varying float h, o;   // a: place, size, light. c: color, dice. A: fall, zoom, zoom trail, fall trail
vec2 at(float u, float z){ float g = .8*u*u, s = (1. - .91*pow(u, 2.6))*exp(z*(.86 + .28*c.w)); return mat2(cos(g), sin(g), -sin(g), cos(g))*a.xy*s; }
void main(){ float u = clamp(A.x*1.15 - .15*c.w, 0., 1.), z = A.y; vec2 p1 = at(u, z), p0 = at(max(0., u - A.w), max(0., z - A.z)), d = p1 - p0; float l = length(d), s = abs(a.z); vec2 n = l > .01 ? d/l : vec2(1., 0.);
  float w = s*.5*(1. - .5*pow(u, 2.6))*exp(min(z, 3.4)*.30); w = a.z > 0. ? clamp(w, .45, 2.1) : w*(1. - .8*u); gl_Position = vec4(0.); vec2 P = V + S + (b.x > 0. ? p1 + n*w : p0 - n*w) + vec2(-n.y, n.x)*b.y*w; gl_Position = vec4(P.x/W.x*2. - 1., 1. - P.y/W.y*2., 0., 1.);
  q = b; h = w/(l + 2.*w); o = a.z > 0. ? 0. : 1.; k = vec4(c.rgb, min(1., a.w*(1. + 1.1*u))*G*mix(1., pow(2.*h, .3), step(.01, l))*(o > .5 ? 1. - smoothstep(.1, .7, u) : 1.)); }`,
      `varying vec4 k; varying vec2 q; varying float h, o; void main(){ float r = length(q), f = o > .5 ? exp(-r*r*5.)*smoothstep(1., .6, r) : h > .42 ? 1. : smoothstep(1., .3, abs(q.y))*(.15 + .85*(q.x*.5 + .5)); gl_FragColor = vec4(k.rgb*k.a*f, 0.); }`, ["a", "c", "b"]);
    P.sky.b = buf([-1, -1, 3, -1, -1, 3]); noise();
    nS = W < 700 ? 420 : 760; nF = W < 700 ? 150 : 260; const s = []; for(let i = 0; i < nS; i++){ const a = [rnd()*6.28318, rnd(), rnd(), rnd()]; for(const q of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) s.push(...a, ...q); } P.star.b = buf(s);
  }
  function ball(f){ const n = f.length/8, s = new Float32Array(n*60), Q = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]; for(let i = 0, o = 0; i < n; i++) for(let v = 0; v < 6; v++){ for(let j = 0; j < 8; j++) s[o++] = f[i*8 + j]; s[o++] = Q[v*2]; s[o++] = Q[v*2 + 1]; } P.ball.b = buf(s); nB = n; }
  const use = (p, ...sz) => { gl.useProgram(p.p); gl.uniform2f(p.u.W, W, H); gl.uniform2f(p.u.V, cx, cy); if(p.u.D) gl.uniform1f(p.u.D, D); gl.uniform1f(p.u.R, maxR); gl.bindBuffer(gl.ARRAY_BUFFER, p.b); const st = sz.reduce((a, b) => a + b, 0)*4; let o = 0; sz.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, o); o += n*4; }); for(let i = sz.length; i < 3; i++) gl.disableVertexAttribArray(i); };
  function draw(t, dt){
    const u = t/COL, b = t - COL - B0;   // b: seconds since the camera started to move
    // the way out: one last push, then the speed is gone in a moment and everything that is left coasts, slower and slower
    if(target === 0 && OUT < 0){ OUT = t; w1 = warp; } const x = OUT < 0 ? -1 : t - OUT;
    if(x >= 0) warp = x < .16 ? w1*(1 + .22*sm(x, 0, .16)) : w1*1.22*Math.exp(-(x - .16)*4.6); else if(b > 0) warp = b < ZT ? 1.4*(.42*b/ZT + .58*sm(b, 0, ZT)) : 1 + .4*Math.exp(-(b - ZT)*2.6);   // one camera move: from rest, into the football, and on at full speed
    const coast = x < 0 ? .02 : .05*Math.exp(-Math.max(0, x - .3)*.75) + .004, lit = x < 0 ? Math.min(1, warp*1.15)*sm(b, .22, 1.0) : w1*(.34 + .66*Math.exp(-Math.max(0, x - .16)*3))*(1 - sm(x, 1.1, 4));
    trav += dt*(coast + warp*1.25); rate = warp*5.25; if(b > 0 && ln < 9) ln += rate*dt;
    const Z = Math.exp(ln), wash = b > 0 ? Math.exp(-Math.pow((b - ZT*.86)/.30, 2)) : 0;
    const dark = Math.max(.62*sm(u, .1, 1)*(b > 0 ? Math.exp(-b*1.2) : 1), .58*Math.pow(Math.min(1, warp), .8)), pt = (nB ? .62 : .95)*Math.pow(cl((u - .45)/.55), 2.2)/(1 + (Z - 1)*.085)*(1 - sm(ln, 3.4, 5.4)), ps = (3 + 7*cl(u))*Math.pow(Z, .80), fl = .46*wash + (x > 0 ? .50*Math.exp(-x*3.2)*(1 - Math.exp(-x*14)) : 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    use(P.sky, 2); gl.uniform4f(P.sky.u.A, Math.max(dark, Math.min(1, wash*1.35)), warp, trav, 0); gl.uniform4f(P.sky.u.B, pt, ps, fl, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if(u < 1){ const m = 1 - sm(u, 0, .74); use(P.star, 4, 2); gl.uniform2f(P.star.u.V, cx + (bx - cx)*m, cy); gl.uniform2f(P.star.u.S, bR, (by - cy)*m); gl.uniform4f(P.star.u.A, 0, 0, u, .9); gl.drawArrays(gl.TRIANGLES, 0, nF*6); }
    if(nB && ln < 5.6){ const m = 1 - sm(u, 0, .74); use(P.ball, 4, 4, 2); gl.uniform2f(P.ball.u.S, (bx - cx)*m, (by - cy)*m); gl.uniform4f(P.ball.u.A, Math.min(1, u), ln, Math.min(.5, rate*.045), .05*(1 - sm(t, COL - .05, COL + .06))); gl.uniform1f(P.ball.u.G, (1 - sm(ln, 3.9, 5.5))/(1 + .95*Math.pow(ln, 1.25))); gl.drawArrays(gl.TRIANGLES, 0, nB*6); }
    if(b > 0 && !css){ use(P.star, 4, 2); gl.uniform2f(P.star.u.S, bR, 0); gl.uniform4f(P.star.u.A, trav, Math.min(1.1, warp), -1, lit); gl.drawArrays(gl.TRIANGLES, 0, nS*6); }
  }
  function frame(now){ if(!run) return; const dt = Math.min(.05, (now - (last || now))/1000), t = (performance.timeOrigin + now - T0)/1000; last = now;
    // a slower graphics chip draws the same picture a little softer
    if(D > .8 && t > .2){ slow += dt > .024 ? 1 : slow > 0 ? -.5 : 0; if(slow > 14){ slow = 0; D *= .68; cvs.width = Math.round(W*D); cvs.height = Math.round(H*D); gl.viewport(0, 0, cvs.width, cvs.height); } }
    draw(Math.max(0, t), dt); if(OUT >= 0 && t - OUT > 4.05){ run = false; gl.clear(gl.COLOR_BUFFER_BIT); post({done: 1}); return; } tick(frame); }
  return m => {
    if(m.cv){ try{ init(m); }catch(e){ post({fail: String(e && e.message || e)}); return; } }
    if(m.stars && gl){ ball(m.stars); post({has: 1}); }
    if(m.target != null){ target = m.target; if(m.decay) decay = m.decay; if(!run && gl){ run = true; last = 0; tick(frame); post({ready: 1}); } }
    if(m.stop) run = false;
  };
}
/* The streaks themselves (Jan 1, after Elijah's phone recording: with 80 leagues the streaks stood still each time Home was being built, because
   Safari only shows a drawn canvas when the page has a free moment). So they are no longer drawn frame by frame: six sheets of star streaks are
   drawn once and the browser's own compositor flies them past, one fixed point, whatever the page is doing. Speeding up, full speed and the
   slowing down on arrival are all worked out ahead and handed over in one go. */
const TUNNEL = {el: null, L: [], K0: .055, K1: 3.3, V: 5.25, TE: 6,
  // speed at b seconds after the camera starts: the same curve as JUMP_CORE
  rate(b){ const sm = x => { x = Math.max(0, Math.min(1, x)); return x*x*(3 - 2*x); }; return b <= 0 ? 0 : b < 1.15 ? 1.4*(.42*b/1.15 + .58*sm(b/1.15)) : 1 + .4*Math.exp(-(b - 1.15)*2.6); },
  sheet(S, d, rnd, n, dots){ const c = document.createElement("canvas"), N = Math.round(S*2*d); c.width = c.height = N; const g = c.getContext("2d"), C = ["#FFFFFF", "#FFFFFF", "#CAB8FF", "#CAB8FF", "#94EBFA", "#A880FF"]; g.translate(N/2, N/2);
    for(let i = 0; i < n; i++){ const a = rnd()*6.28318, r = S*d*.3*Math.exp(rnd()*Math.log(1/.3))*.985, z = rnd(), q = rnd(), w0 = (.34 + 1.05*z*z)*2.1*r/(S*d)*d*.62, w = Math.max(.85, w0), len = r*Math.min(.88, .48 + .42*z), x = Math.cos(a), y = Math.sin(a), col = C[q*6|0]; g.globalAlpha = (.34 + .66*z)*Math.max(.45, Math.min(1, w0/w)); // never thinner than the picture can hold: fainter instead
      if(dots){ g.fillStyle = col; g.globalAlpha *= .8; g.beginPath(); g.arc(x*r, y*r, w*1.05, 0, 7); g.fill(); continue; }
      const gr = g.createLinearGradient(x*(r - len), y*(r - len), x*r, y*r); gr.addColorStop(0, col + "00"); gr.addColorStop(.55, col + "66"); gr.addColorStop(1, col); g.fillStyle = gr;
      g.beginPath(); g.moveTo(x*(r - len), y*(r - len)); g.lineTo(x*r - y*w, y*r + x*w); g.arc(x*r, y*r, w, a + 1.5708, a - 1.5708, true); g.closePath(); g.fill(); }
    return c; },
  // the film's gas rushing past: soft rays of light, small and blurry on purpose, so they cost almost nothing
  gas(rnd){ const c = document.createElement("canvas"), N = 512; c.width = c.height = N; const g = c.getContext("2d"), C = ["146,62,206", "104,70,232", "176,70,196", "74,78,236"]; g.translate(N/2, N/2); g.globalCompositeOperation = "lighter";
    if(g.createConicGradient){ const R = []; for(let i = 0; i < 17; i++) R.push([rnd()*6.28318, .05 + rnd()*.10, C[i%4].split(",").map(Number), .22 + .36*rnd()]); const cg = g.createConicGradient(0, 0, 0), M = 240;
      for(let j = 0; j <= M; j++){ let r = 0, v = 0, b = 0, A = 0; for(const [a, w, q, k] of R){ let d = Math.abs(j/M*6.28318 - a); d = Math.min(d, 6.28318 - d)/w; const x = k*Math.exp(-d*d); A += x; r += q[0]*x; v += q[1]*x; b += q[2]*x; } cg.addColorStop(j/M, `rgba(${r/A|0},${v/A|0},${b/A|0},${Math.min(.8, A).toFixed(3)})`); }
      g.fillStyle = cg; g.fillRect(-N/2, -N/2, N, N); const m = g.createRadialGradient(0, 0, N*.02, 0, 0, N*.49); for(const [o, x] of [[0, 0], [.2, .42], [.45, 1], [.7, .74], [.88, .2], [1, 0]]) m.addColorStop(o, `rgba(0,0,0,${x})`); g.globalCompositeOperation = "destination-in"; g.fillStyle = m; g.fillRect(-N/2, -N/2, N, N); g.globalCompositeOperation = "lighter"; }
    else for(let i = 0; i < 17; i++){ const a = rnd()*6.28318, w = .05 + rnd()*.16, r = N*(.30 + .2*rnd()), q = C[i%4], k = .035 + .05*rnd(), gr = g.createRadialGradient(0, 0, N*.02, 0, 0, r); gr.addColorStop(0, `rgba(${q},0)`); gr.addColorStop(.4, `rgba(${q},${k})`); gr.addColorStop(.7, `rgba(${q},${k*.8})`); gr.addColorStop(1, `rgba(${q},0)`); g.fillStyle = gr;
      for(let j = 1; j <= 7; j++){ g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, a - w*j/7, a + w*j/7); g.closePath(); g.fill(); } }
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, N*.24); gr.addColorStop(0, "rgba(92,78,240,.5)"); gr.addColorStop(.45, "rgba(84,62,214,.22)"); gr.addColorStop(1, "rgba(80,50,200,0)"); g.fillStyle = gr; g.fillRect(-N/2, -N/2, N, N); return c; },
  // place and light of a sheet at phase p (1 = once from the far end to past the camera); every pass it has turned, so no pattern repeats
  at(l, p, k){ const f = p - Math.floor(p); if(l.g) return {transform: `rotate(${((Math.floor(p)%3)*97 + l.a).toFixed(1)}deg) scale(${(.95*Math.pow(2.5, f)).toFixed(4)})`, opacity: +(Math.sin(Math.PI*f)**2*k).toFixed(3)}; const s = this.K0*Math.pow(this.K1/this.K0, f); return {transform: `rotate(${((Math.floor(p)%3)*137 + l.a).toFixed(1)}deg) scale(${s.toFixed(4)})`, opacity: +(Math.min(1, f*3.4)*k).toFixed(3)}; },
  // the whole flight of one sheet as keyframes: ph(t) its phase, k(t) its light, over T seconds
  path(l, T, ph, k, n){ const K = []; let p0 = ph(0); K.push({offset: 0, ...this.at(l, p0, k(0))}); for(let i = 1; i <= n; i++){ const t = T*i/n, p = ph(t); if(Math.floor(p + 1e-9) > Math.floor(p0 + 1e-9)){ let a = T*(i - 1)/n, b = t; const w = Math.floor(p + 1e-9); for(let j = 0; j < 16; j++){ const m = (a + b)/2; if(ph(m) < w) a = m; else b = m; }
          const o = Math.min(.9998, b/T); K.push({offset: o, ...this.at(l, w - 1e-4, k(b))}); if(i < n || b < T*.9999) K.push({offset: Math.min(.9999, o + 1e-5), ...this.at(l, w + 1e-4, k(b))}); else { p0 = p; continue; } }
        K.push({offset: i/n, ...this.at(l, i === n && Math.abs(p - Math.round(p)) < 1e-6 ? p - 1e-4 : p, k(t))}); p0 = p; } for(let i = 1; i < K.length; i++) if(K[i].offset <= K[i-1].offset) K[i].offset = Math.min(1, K[i-1].offset + 1e-6); K[K.length-1].offset = 1; return K; },
  start(x, y, wait, gas){ this.drop(); const W = innerWidth, H = Math.max(innerHeight, screen && screen.height ? Math.min(screen.height, innerHeight + 160) : 0), S = Math.ceil(Math.hypot(Math.max(x, W - x), Math.max(y, H - y))), d = Math.min(W < 700 ? 1.5 : 1, 560/S, window.devicePixelRatio || 1), el = this.el = document.createElement("i"); let sd = 771; const rnd = () => (sd = sd*16807 % 2147483647)/2147483647;
    el.id = "ffutun"; el.setAttribute("aria-hidden", "true"); this.L = []; const N = 6, TE = this.TE, V = this.V/Math.log(this.K1/this.K0); this.t0 = performance.now() + wait;
    if(gas) for(let i = 0; i < 3; i++){ const l = {g: 1, a: i*40, p: i/3, v: .95, c: this.gas(rnd)}, b = document.createElement("b"); b.style.cssText = `left:${x - S}px;top:${y - S}px;width:${S*2}px;height:${S*2}px`; b.appendChild(l.c); el.appendChild(b); l.b = b; this.L.push(l); }
    for(let i = 0; i < N; i++){ const l = {dot: i%2 === 0, a: i*61, p: i/N + .02, v: V*(.80 + .44*((i*3)%N)/(N - 1)), seed: sd}, b = document.createElement("b"); l.c = this.sheet(S, d, rnd, W < 700 ? 62 : 104); b.style.cssText = `left:${x - S}px;top:${y - S}px;width:${S*2}px;height:${S*2}px`; b.appendChild(l.c); el.appendChild(b); l.b = b; l.S = S; l.d = d; this.L.push(l); }
    const sm = (q, a, b) => { q = Math.max(0, Math.min(1, (q - a)/(b - a))); return q*q*(3 - 2*q); };
    // how far a sheet has come b seconds in
    const G = [0]; for(let i = 1; i <= 400; i++) G.push(G[i-1] + this.rate((i - .5)*.005)*.005); this.run = b => b <= 0 ? 0 : b >= 2 ? G[400] + (b - 2)*1.02 : G[Math.floor(b*200)] + (G[Math.min(400, Math.floor(b*200) + 1)] - G[Math.floor(b*200)])*(b*200%1);
    for(const l of this.L){ const q = l.p + this.run(TE)*l.v; l.pe = q; l.in = l.b.animate(this.path(l, TE, t => l.p + this.run(t)*l.v, t => sm(t, .10, .85), 210), {duration: TE*1000, delay: wait, fill: "backwards"});
      const T = 3/l.v; l.T = T; l.go = l.b.animate(this.path(l, T, t => q + t*l.v, () => 1, 42), {duration: T*1000, delay: wait + TE*1000, iterations: Infinity}); }
    document.body.insertBefore(el, HYPER.el ? HYPER.el.nextSibling : document.body.firstChild); },
  // what the slow drift needs, drawn while the jump still runs
  ready(){ for(const l of this.L) if(!l.g && l.dot && !l.o && this.el){ let sd = l.seed; const rnd = () => (sd = sd*16807 % 2147483647)/2147483647; l.o = this.sheet(l.S, l.d*.7, rnd, W700() ? 62 : 104, true); l.o.style.opacity = 0; l.b.appendChild(l.o); return true; } return false; },
  out(){ if(!this.el || this.gone) return; this.gone = true; const b0 = (performance.now() - this.t0)/1000, T = 4, v0 = Math.max(.35, Math.min(1.25, this.rate(b0))), G = [0], n = 800; const sm = (q, a, b) => { q = Math.max(0, Math.min(1, (q - a)/(b - a))); return q*q*(3 - 2*q); };
    const r = x => (x < .16 ? v0*(1 + .22*sm(x, 0, .16)) : v0*1.22*Math.exp(-(x - .16)*4.6)) + .045*Math.exp(-Math.max(0, x - .3)*.7); for(let i = 1; i <= n; i++) G.push(G[i-1] + r((i - .5)*T/n)*T/n); const run = t => { const q = Math.max(0, Math.min(n, t/T*n)), i = Math.floor(q); return G[i] + ((G[i+1] ?? G[i]) - G[i])*(q - i); };
    for(const l of this.L){ const q = b0 < this.TE ? l.p + this.run(b0)*l.v : l.pe + (b0 - this.TE)*l.v, k0 = b0 < this.TE ? sm(b0, .10, .85) : 1;
      const a = l.b.animate(this.path(l, T, t => q + run(t)*l.v, l.g ? t => k0*Math.exp(-Math.max(0, t - .1)*2.2)*(1 - sm(t, .6, 2)) : t => k0*(.42 + .58*Math.exp(-Math.max(0, t - .16)*3))*(1 - sm(t, 1.1, 4)), 110), {duration: T*1000, fill: "forwards"}); l.in.cancel(); l.go.cancel(); l.x = a;
      if(!l.g) l.c.animate([{opacity: 1}, {opacity: 1, offset: .05}, {opacity: .45, offset: .10}, {opacity: 0, offset: .20}, {opacity: 0}], {duration: T*1000, fill: "forwards"}); if(l.o) l.o.animate([{opacity: 0}, {opacity: 0, offset: .05}, {opacity: .9, offset: .16}, {opacity: .9}], {duration: T*1000, fill: "forwards"}); }
    this.t = setTimeout(() => { this.drop(); if(!HYPER.w && HYPER.el && !HYPER.fn) HYPER.drop(); }, T*1000 + 60); },
  drop(){ clearTimeout(this.t); this.gone = false; if(this.el){ this.el.remove(); this.el = null; } this.L = []; } };
const W700 = () => innerWidth < 700;
const JUMP = {on: false, at: 0, COL: 950, HOLD: 3400, want: 0, has: 0, bare: 0,
  can(){ if(this._c == null) try{ const c = document.createElement("canvas"), g = c.getContext("webgl", {failIfMajorPerformanceCaveat: true}); this._c = !!g; const x = g && g.getExtension("WEBGL_lose_context"); if(x) x.loseContext(); }catch(_){ this._c = false; } return this._c; },
  // how far the sign-in ball has fallen in, 0 to 1 (orb6Frame asks on every frame)
  fall(cv, now){ return this.on && cv._login && this.at ? Math.max(0, Math.min(1, (now - this.at)/this.COL)) : 0; },
  // the ball's stars, as the page draws them this very moment: place, size, light, color and a dice roll
  pick(L, p, x, y, sz, a, col, k){ const n = parseInt(col.slice(1), 16), r = (n >> 16)/255, g = (n >> 8 & 255)/255, b = (n & 255)/255; if(k === 8){ L.push(x, y, -sz*3.2, a*.8, .75, .9, 1, p.q || 0); return; }
    if(k === 6 && p.s > .0125 && p.kind !== 3) L.push(x, y, -sz*3.4, a*.40, .78, .72, 1, p.q || 0); L.push(x, y, sz, a, r, g, b, p.q || 0); },
  hand(L, s){ this.want = 0; for(let i = 0; i < L.length; i += 8){ L[i] *= s; L[i+1] *= s; L[i+2] *= s; } this.send({stars: new Float32Array(L)}); },
  send(m){ if(HYPER.w) HYPER.w.postMessage(m); else if(HYPER.fn) HYPER.fn(m); },
  shrink(cv, now){ this.bare = 1; const K = [], f = (now - this.at)/this.COL; for(let i = 0; i <= 12; i++){ const u = Math.min(1, f + (1 - f)*i/12); K.push({transform: `scale(${(1 - .97*Math.pow(u, 2.6)).toFixed(4)})`, opacity: 1 - Math.pow(u, 5)}); } cv.style.transformOrigin = "50% 47%"; this.an = cv.animate(K, {duration: Math.max(1, (1 - f)*this.COL), fill: "forwards"}); },
  start(at){
    const quick = INTRO.quick && !this.on, W = innerWidth, H0 = innerHeight, H = Math.max(H0, screen && screen.height ? Math.min(screen.height, H0 + 160) : H0), dpr = Math.min(window.devicePixelRatio || 1, 1.5), cv = document.createElement("canvas"), o = $("orb"), r = o && o.getBoundingClientRect();
    at ||= HSEAT.get(); HYPER.cx = at ? at.x : W/2; HYPER.cy = at ? at.y : H0/2; cv.id = "ffuhs"; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = `width:${W}px;height:${H}px`; document.body.insertBefore(cv, document.body.firstChild); HYPER.el = cv; HYPER.on = true; if(quick) this.at = 0; else this.at ||= performance.now(); const t0 = quick ? performance.now() : this.at;
    if(!TUNNEL.el) TUNNEL.start(HYPER.cx, HYPER.cy, quick ? 30 : Math.max(0, t0 + this.COL + 60 - performance.now()), quick);
    if(quick){ cv.style.display = "none"; return; } // a return visit needs no drawing at all: the sheets are everything it shows
    // the sky comes closer with the camera; it is back in its place while the football's light covers the screen
    const sp = $("space"); if(sp && !this.nw){ sp.style.transformOrigin = HYPER.cx + "px " + HYPER.cy + "px"; sp.animate([{transform: "scale(1)", easing: "cubic-bezier(.55,0,.9,.5)"}, {transform: "scale(1.55)"}], {delay: this.at + this.COL + 60 - performance.now(), duration: 1010}); }
    const got = m => { if(m.ready) this.want = 1; else if(m.has) this.has = 1; else if(m.done) HYPER.drop(); else if(m.fail && HYPER.w && !this.nw) again(); else if(m.fail){ console.warn("FFU jump", m.fail); this._c = false; HYPER.drop(); TUNNEL.drop(); if(document.body.classList.contains("ffuhyper")) HYPER.start(1, at); } };
    // no drawing in a worker here (an older Safari, or a page that doesn't allow one): the same picture on the page's own thread
    const again = () => { this.nw = true; HYPER.drop(); this.start(at); };
    const msg = {W, H, cx: HYPER.cx, cy: HYPER.cy, dpr, target: 1, t0: performance.timeOrigin + t0, col: this.COL/1000, css: 1, ball: r ? {x: r.left + r.width/2, y: r.top + r.height*.47, R: Math.min(r.width, r.height)*.235} : {x: HYPER.cx, y: HYPER.cy, R: 90}};
    try{ if(this.nw || !cv.transferControlToOffscreen || typeof Worker !== "function") throw 0;
      const url = URL.createObjectURL(new Blob([`const h=(${JUMP_CORE.toString()})(m=>postMessage(m));onmessage=e=>h(e.data);`], {type: "text/javascript"})), w = new Worker(url); URL.revokeObjectURL(url);
      const off = cv.transferControlToOffscreen(); msg.cv = off; w.onmessage = e => got(e.data); w.onerror = () => { if(HYPER.w === w && !this.nw) again(); }; w.postMessage(msg, [off]); HYPER.w = w; return; }catch(_){ }
    msg.cv = cv; HYPER.fn = JUMP_CORE(m => setTimeout(() => got(m), 0)); HYPER.fn(msg); },
  // the page is painted once, too faint to see, while the stars still cover it, so the docking starts with nothing left to do. True while that goes on
  preAt: 0, pre(){ const n = performance.now(); if(!this.preAt){ this.preAt = n; const b = document.body.classList; b.add("ffupre"); b.remove("ffuhyper");
      // one piece every few frames, so the graphics chip never gets the whole page at once
      const L = [...document.querySelectorAll("#main > .hh3,.top,#ccrail,#ccside,.dock,#main > :not(.hh3)")].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.top < innerHeight; }); this.left = L.length;
      const one = () => { if(!L.length && TUNNEL.ready()){ setTimeout(one, 16); return; } const e = L.shift(); if(!e || !b.contains("ffupre")){ setTimeout(() => this.left = 0, INTRO.quick ? 50 : 120); return; } e.classList.add("jp"); requestAnimationFrame(() => INTRO.quick ? setTimeout(one, 0) : requestAnimationFrame(() => setTimeout(one, 12))); }; one(); return true; }
    return this.left > 0 && n - this.preAt < (INTRO.quick ? 650 : 1600); },
  end(){ this.on = false; this.want = this.has = this.bare = 0; if(this.an){ this.an.cancel(); this.an = null; } this.at = this.preAt = 0; document.body.classList.remove("ffujump", "ffupre"); for(const e of document.querySelectorAll(".jp")) e.classList.remove("jp"); }
};
// asked ahead of time, so the tap itself has nothing to work out; and the film's lettering for the loading line
if(!S.username && INTRO.on()) uiIdle().then(() => { JUMP.can(); if(!document.querySelector('link[href*="Jost"]')){ const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Jost:wght@300&display=swap"; document.head.appendChild(l); } });
{ const _s = HYPER.start; HYPER.start = function(target, at){ if(!this.el && (JUMP.on ? JUMP.can() : INTRO.quick && typeof Element.prototype.animate === "function")) return JUMP.start(at); return _s.apply(this, arguments); }; }
{ const _w = warpIn; warpIn = function(){ JUMP.on = INTRO.on() && JUMP.can(); JUMP.at = JUMP.on ? performance.now() : 0; JUMP.want = JUMP.has = JUMP.bare = 0; if(JUMP.on) document.body.classList.add("ffujump"); const r = _w.apply(this, arguments);
    if(JUMP.on){ INTRO.hyperUntil = JUMP.at + JUMP.HOLD; INTRO.until = INTRO.hyperUntil + INTRO.LEN; } return r; }; }
/* The sound (Jan 1). Elijah: it has to match the picture, stay subtle, never annoy on the hundredth sign-in, and belong to the film. So it is the
   film's own low D and A, pure tones only (no air, no hiss), moving with the camera: it leans in as the football falls, hushes at the point of light,
   rises as we fly in, holds at full speed, and lets go as we shoot out. One far-off boom and a soft open D, the same each time, mark the arrival.
   The short jump on a return visit uses the same voice, without the fall. */
HUM.graph = function(c, at){
  const fall = JUMP.on, t0 = fall ? Math.max(0, at - (performance.now() - JUMP.at)/1000) : at, out = c.createGain(), dry = c.createGain(), lp = c.createBiquadFilter(), hum = c.createGain(), bend = c.createConstantSource(), hall = c.createConvolver(), wet = c.createGain(), live = [bend];
  out.gain.value = .15; out.connect(c.destination); dry.connect(out); dry.connect(hall); hall.connect(wet); wet.gain.value = .55; wet.connect(out);
  { const N = Math.round(c.sampleRate*1.5), b = c.createBuffer(1, N, c.sampleRate), d = b.getChannelData(0); let y = 0; for(let i = 0; i < N; i++){ y += .12*(Math.random()*2 - 1 - y); d[i] = y*Math.exp(-i/N*5.5); } hall.buffer = b; }
  lp.type = "lowpass"; lp.Q.value = .2; hum.connect(lp); lp.connect(dry); bend.start(at); hum.gain.value = 0;
  for(const [f, g, r] of [[36.71, .34, .11], [55, .30, .17], [73.42, .34, .13], [110, .24, .19], [146.83, .17, .15], [220, .12, .21], [293.66, .065, .17]]) for(const s of [-1, 1]){ const o = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), d = c.createGain();
    o.frequency.value = f*(1 + s*.0016); a.gain.value = g*.5; l.frequency.value = r*(1 + s*.2); d.gain.value = g*.12; l.connect(d); d.connect(a.gain); bend.connect(o.detune); o.connect(a); a.connect(hum); o.start(at); l.start(at); live.push(o, l); }
  const hold = (p, t) => { if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const x = p.value; p.cancelScheduledValues(t); p.setValueAtTime(x, t); } };
  // a curve drawn from the picture's own timing, from wherever the sound could start
  const draw = (p, f, a, b) => { a = Math.max(a, at); if(b - a < .05) return; const n = 48, v = new Float32Array(n); for(let i = 0; i < n; i++) v[i] = f(a + (b - a)*i/(n - 1) - t0); p.setValueCurveAtTime(v, a, b - a); };
  const sm = (x, a, b) => { x = Math.max(0, Math.min(1, (x - a)/(b - a))); return x*x*(3 - 2*x); };
  if(fall){ const C = JUMP.COL/1000;
    draw(hum.gain, x => x < C + .1 ? .46*sm(x, at - t0, .6)*(1 - .86*sm(x, .70, C + .04)) : .0644 + .80*sm(x, C + .1, C + 1.21), t0, t0 + C + 1.26);
    draw(bend.offset, x => x < C + .06 ? 260*Math.pow(Math.min(1, x/C), 2.6) : 260*(1 - sm(x, C + .06, C + .22)) - 240*sm(x, C + .06, C + .3)*(1 - sm(x, C + .25, C + 1.21)), t0, t0 + C + 1.26);
    draw(lp.frequency, x => x < C + .1 ? 420 - 200*sm(x, .5, C) : 220 + 520*sm(x, C + .1, C + 1.21), t0, t0 + C + 1.26); }
  else { lp.frequency.value = 260; hum.gain.setValueAtTime(0, at); hum.gain.setTargetAtTime(.35, at, .3); bend.offset.setValueAtTime(-240, at); }
  const note = (t, f0, f1, k, g, a, d) => { const o = c.createOscillator(), v = c.createGain(); o.frequency.setValueAtTime(f0, t); if(f1 !== f0) o.frequency.setTargetAtTime(f1, t, k); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.setTargetAtTime(0, t + a, d); o.connect(v); v.connect(dry); o.start(t); o.stop(t + a + d*6); };
  return {out: hum,
    jump(t){ if(fall) return; hold(hum.gain, t); hum.gain.setTargetAtTime(.8, t, .35); bend.offset.setTargetAtTime(0, t, .4); lp.frequency.setTargetAtTime(700, t, .4); },
    land(t, len){ hold(hum.gain, t); hold(bend.offset, t); hold(lp.frequency, t); hum.gain.setTargetAtTime(0, t + .10, len > 1.5 ? .34 : len/5); bend.offset.setTargetAtTime(-320, t + .10, .5); lp.frequency.setTargetAtTime(200, t + .10, .3);
      if(len > 1.5){ note(t + .12, 78, 30, .16, .62, .05, .42); note(t + .12, 150, 73.4, .10, .26, .04, .30);
        for(const [f, g, w] of [[73.42, .20, 0], [110, .15, .05], [146.83, .13, .1], [220, .105, .18], [293.66, .075, .26], [440, .022, .34]]) for(const s of [-1, 1]) note(t + .30 + w, f*(1 + s*.0014), f*(1 + s*.0014), 1, g*.5, .40, .72); }
      for(const o of live) o.stop(t + len + 1); }}; };
{ const _l = HUM.land; HUM.land = function(len){ return _l.call(this, INTRO.quick || len > 2 ? Math.min(len, 3) : len); }; }
// the football's seat on Home, known before Home is there: the jump flies to that very spot, so the ball comes to rest exactly where it appeared.
// Every size now, phones too (they used to aim at the middle of the screen, and the ball then slid up to its seat)
HSEAT.wide = () => true;
HSEAT.key = () => innerWidth + "x" + innerHeight + (document.body.classList.contains("rail-slim") ? "s" : "w");
HSEAT.get = function(){ const s = store.get("hyperSeat", null); return s && s.k === this.key() ? s : this.guess(); };
HSEAT.guess = function(){ const W = innerWidth, pt = (T, x) => { let i = 1; while(i < T.length - 1 && x > T[i][0]) i++; const [a, b] = T[i-1], [d, e] = T[i]; return Math.round(b + (e - b)*Math.max(0, Math.min(1, (x - a)/(d - a)))); };
  if(W < 1100) return {x: Math.round(W/2), y: pt(SEATY, W)};
  const b = document.body, add = ["cc-ready", "homealt"].filter(k => !b.classList.contains(k)); b.classList.add(...add); const s = getComputedStyle(b), L = parseFloat(s.getPropertyValue("--nvL")) || 0, R = parseFloat(s.getPropertyValue("--nvR")) || 0; b.classList.remove(...add); return {x: Math.round(L + (W - L - R)/2), y: 410}; };
const SEATY = [[360, 367], [375, 376], [390, 384], [430, 390], [768, 419]];
// the arrival (Elijah: "shooting out" of hyperspeed into the slow drift of space): the ball leaves the same vanishing point for the same
// seat as before, but fast at first, then it floats the rest of the way; the page floats in after it (jump.css, body.ffudrift)
{ const _p = INTRO.play; INTRO.play = function(){
    if(JUMP.on && !this.quick){ const now = performance.now(), wait = HYPER.el && (JUMP.pre() || (document.querySelector(".hh3 #orb") && !ORB2_NEB.done && now < JUMP.at + JUMP.HOLD + 900));
      if(wait){ this.until = now + 60 + this.LEN; setTimeout(() => this.play(), 50); return; } const moving = !!HYPER.el; JUMP.end(); if(moving){ const b = document.body.classList, L = this.LEN; b.add("ffudrift"); JUMP.arr = 0; JUMP.arrK = 1; HUM.land(3); ORB.hb = .22; ORB.boost = 0; ORB.vel = 0;
        this.LEN = 4400; try{ return _p.apply(this, arguments); } finally { this.LEN = L; const off = () => b.contains("ffuintro") ? setTimeout(off, 60) : b.remove("ffudrift"); setTimeout(off, 4700); } } }
    // a return visit lands the same way, only sooner
    else if(this.quick && TUNNEL.el){ if(JUMP.pre()){ this.until = performance.now() + 60 + this.QLEN; setTimeout(() => this.play(), 30); return; } JUMP.end(); const b = document.body.classList; b.add("ffuswift"); JUMP.arr = 0; JUMP.arrK = 1.7; const off = () => b.contains("ffuquick") ? setTimeout(off, 60) : b.remove("ffuswift"); /* always the last to go: without it the older landing would play again, a blink */ setTimeout(off, this.QLEN + 260); }
    return _p.apply(this, arguments); }; }
{ const _s = HYPER.set; HYPER.set = function(target){ if(target === 0) TUNNEL.out(); return _s.apply(this, arguments); }; }
{ const _l = LANDING.live; LANDING.live = function(){ return _l.apply(this, arguments) || (INTRO.busy() && document.body.classList.contains("ffupre")); }; }
// the ball gets to finish its fall before anything redraws the page, and the page warms up just before the landing.
// A username Sleeper doesn't know comes straight back to the sign-in screen
{ const _r = render; render = function(){ if(JUMP.on && S.warping) return; const r = _r.apply(this, arguments);
    if(JUMP.on && !INTRO.pending && S.results.length && !JUMP.preAt && !JUMP.w8){ JUMP.w8 = 1; setTimeout(() => { JUMP.w8 = 0; if(JUMP.on && HYPER.el) JUMP.pre(); }, Math.max(60, INTRO.hyperUntil - performance.now() - 900)); }
    if(INTRO.quick && !INTRO.pending && S.results.length && TUNNEL.el && !TUNNEL.gone && !JUMP.preAt && !JUMP.w8){ JUMP.w8 = 1; setTimeout(() => { JUMP.w8 = 0; if(INTRO.quick && TUNNEL.el && !TUNNEL.gone) JUMP.pre(); }, 0); }
    if(S.error && !S.warping && JUMP.on && INTRO.pending && currentView() === "connect"){ INTRO.pending = false; INTRO.until = 0; HUM.land(1); TUNNEL.drop(); HYPER.drop(); JUMP.end(); document.body.classList.remove("ffuhyper", "ffuwarp"); }
    return r; }; }

/* A slow phone (Jan 1). Elijah: why is it slow, it isn't that crazy of an animation? It wasn't the animation: behind the stars the page kept redrawing
   the football, the sky and the little marks, which nobody can see there, and it laid out every league row at once. All of that waits for the landing now. */
JUMP.hides = function(){ const b = document.body.classList; return b.contains("ffuhyper") && (INTRO.quick || this.preAt > 0) || b.contains("ffupre"); };
/* Everything around the football arrives (Jan 1). Elijah: the orbiting stars and satellites just appear rather than come from somewhere.
   One clock for the landing, in seconds: 0 behind the stars, past 5 when all is in orbit. It counts drawn time, so a slow phone never skips the way in. */
JUMP.arr = 9; JUMP.arrK = 1;
JUMP.arrive = function(dt){ const b = document.body.classList; if(b.contains("ffupre")) return this.arr = 0; if(this.arr < 5) this.arr = b.contains("ffudrift") || b.contains("ffuswift") ? this.arr + dt*this.arrK : 9; return this.arr; };
{ const _f = ORB.frame; let at = 0; ORB.frame = function(now){
    if(JUMP.hides()){ JUMP.nebAt = ORB2_NEB.done ? JUMP.nebAt || performance.now() : 0; if(!document.body.classList.contains("ffupre")){ this.last = now; ORB2_NEB.warm(105); return; } if(now - at < 140){ this.last = now; ORB2_NEB.warm(105); return; } at = now; }
    return _f.apply(this, arguments); }; }
{ const _l = MARKS.loop; let at = 0; MARKS.loop = function(now){ if(JUMP.hides()){ if(now - at < 140 || !document.body.classList.contains("ffupre")){ this.last = now; requestAnimationFrame(t => this.loop(t)); return; } at = now; } return _l.call(this, now); }; }
{ const _d = SPACE.draw; SPACE.draw = function(){ if(JUMP.hides()) return; return _d.apply(this, arguments); }; }
