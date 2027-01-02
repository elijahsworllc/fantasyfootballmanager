/* ---------- the sign-in and Home ball (Dec 31): the FFU football as a living star cluster with its own nebula ----------
   The intro film (snap.js) ends on exactly these stars, so nothing swaps when the page takes over. Only the sign-in screen (.hero1)
   and the Home hero (.hh3) use this; Ask and every other ball keep the engine in orb.js, with its own particles (ORB.P; these are ORB.P6). */
/* ---- the football's nebula: a real volume of gas, lit from within, ray-marched on the graphics chip. The same recipe as the intro
   film's, baked once into a small 3D texture. The pointer parts it and it closes again. If the device has no WebGL2 the stars stand alone. */
const ORB2_A = .64, ORB2_UW = .72, ORB2_PH = .70;
const ORB2_GL = {}, ORB2_GB = [1e9, 1e9, -1e9, -1e9];
"94.166.180.252.267.299.312.345|93.166.180.253.266.300.311.345|93.166.179.253.265.300.311.345|93.166.179.253.265.300.311.345|92.166.179.253.265.300.310.345|92.166.179.253.265.300.310.345|92.166.179.252.265.299.310.345|92.166.179.252.265.299.310.345|92.166.179.252.265.299.310.345|92.166.178.252.265.299.310.344|92.165.178.252.264.299.310.344|92.165.178.252.264.299.310.344|91.165.178.252.264.299.310.344|91.165.178.252.264.299.309.344|91.165.178.251.264.299.309.344|91.165.178.251.264.298.309.344|91.165.177.251.264.298.309.344|91.165.177.251.264.298.309.344|91.164.177.251.264.298.309.343|91.164.177.251.263.298.309.343|91.164.177.251.263.298.309.343|90.164.177.251.263.298.308.343|90.164.177.250.263.298.308.343|90.164.177.250.263.297.308.343|90.164.176.250.263.297.308.343|90.164.176.250.263.297.308.342|90.163.176.250.263.297.308.342|90.163.176.250.262.297.308.342|90.163.176.250.262.297.307.342|89.162.176.249.262.297.307.342|89.125.176.211.262.297.307.342|89.124.176.210.262.297.307.342|89.124.176.210.262.296.307.342|89.124.175.210.262.296.307.341|89.123.175.210.262.296.307.341|89.123.175.210.261.296.307.341|88.123.175.210.261.296.306.341|88.123.175.210.261.296.306.341|88.123.175.209.261.296.306.341|88.123.175.209.261.296.306.341|88.123.175.209.261.295.306.340|88.123.174.209.261.295.306.340|88.122.174.209.260.295.306.340|88.122.174.209.260.295.306.340|87.122.174.209.260.295.305.340|87.122.174.209.260.295.305.340|87.122.174.209.260.295.305.340|87.122.174.208.260.295.305.340|87.122.174.208.260.294.305.340|87.121.174.208.260.294.305.339|87.122.173.208.260.294.305.339|87.142.173.229.259.294.305.339|86.143.173.230.259.294.305.339|86.143.173.230.259.294.304.339|86.143.173.230.259.294.304.339|86.143.173.230.259.294.304.339|86.143.173.229.259.293.304.339|86.143.173.229.259.293.304.339|86.143.172.229.258.293.304.338|86.142.172.229.258.293.304.338|86.142.172.229.258.293.304.338|85.142.172.229.258.293.304.338|85.142.172.229.258.293.303.338|85.142.172.229.258.293.303.338|85.142.172.228.258.292.303.338|85.142.172.228.258.292.303.338|85.142.171.228.258.292.303.337|85.141.171.228.257.292.303.337|85.141.171.228.257.292.303.337|85.141.171.228.257.292.302.337|84.141.171.228.257.292.302.337|84.141.171.228.257.292.302.337|84.141.171.228.257.292.302.337|84.141.171.227.257.291.302.337|84.141.170.227.257.291.302.336|84.141.170.227.256.291.302.336|84.140.170.227.256.291.302.336|84.140.170.227.256.291.302.336|83.140.170.227.256.291.301.336|83.140.170.227.256.291.301.336|83.139.170.226.256.291.301.336|83.138.170.225.256.291.301.336|83.118.169.204.256.290.301.335|83.118.169.204.256.290.301.335|83.117.169.204.255.290.301.335|83.117.169.204.255.290.300.335|82.117.169.204.255.290.300.335|82.117.169.203.255.290.300.335|82.117.169.203.255.290.300.335|82.117.169.203.255.290.300.334|82.117.169.203.255.290.300.334|82.116.168.203.255.289.300.334|82.116.168.203.254.289.300.334|81.116.168.203.254.289.299.334|81.116.168.203.254.289.299.334|81.116.168.203.254.289.299.334|81.116.168.202.254.289.299.333|81.116.168.202.254.289.299.333|81.116.168.202.254.289.299.333|81.115.167.202.254.289.298.333|81.115.167.202.254.289.298.333|80.115.167.202.254.289.297.332|80.115.167.202.254.290.296.332|80.115.167.202.254.291.295.332|80.115.167.201.254.332|80.115.167.201.254.331|80.114.167.201.254.331|80.114.167.201.255.330|80.114.166.201.255.330|80.114.166.201.255.329|79.114.166.201.255.329|79.114.166.201.255.328|79.114.166.201.256.328|79.114.166.200.256.327|79.114.166.200.256.327|79.113.166.200.257.326|79.113.165.200.257.325|79.113.165.200.258.325|79.113.165.200.258.324|78.113.165.200.259.323|78.113.165.200.259.322|78.113.165.199.260.321|78.113.165.199.261.320|78.112.164.199.262.319|78.112.164.199.263.318|78.112.164.199.264.317|78.112.164.199.265.315|77.112.164.199.266.314|77.112.164.198.267.312|77.112.164.198.269.310|77.112.164.198.271.308|77.111.164.198.273.306|78.110.164.197.276.303|280.299|286.287".split("|").forEach((r, y) => { const v = r.split(".").map(Number); if(v.length < 2) return; ORB2_GL[y + 8] = v; ORB2_GB[1] = Math.min(ORB2_GB[1], y + 8); ORB2_GB[3] = Math.max(ORB2_GB[3], y + 9); ORB2_GB[0] = Math.min(ORB2_GB[0], v[0]); ORB2_GB[2] = Math.max(ORB2_GB[2], v[v.length - 1]); });
const ORB2_NEB = {ok:null, layer:0, NX:144, NY:88, NZ:88, k:0, x:0, y:0, vx:0, vy:0,
  init(){ this.ok = false; const cv = this.cv = document.createElement("canvas"); cv.width = cv.height = 4; const g = cv.getContext("webgl2", {alpha:true, premultipliedAlpha:true, antialias:false, powerPreference:"low-power"}); if(!g) return; this.g = g;
    cv.addEventListener("webglcontextlost", e => { e.preventDefault(); this.ok = false; }); cv.addEventListener("webglcontextrestored", () => { this.ok = null; this.layer = 0; });
    const VS = "#version 300 es\nin vec2 p; out vec2 q; void main(){ q=p; gl_Position=vec4(p,0.,1.); }", H = "#version 300 es\nprecision highp float; precision highp sampler3D; in vec2 q; out vec4 o;\n";
    const NO = `float h31(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p,int k){ float a=0.5,s=0.0; for(int i=0;i<k;i++){ s+=a*vn(p); p=p*2.03+vec3(7.1,3.7,5.3); a*=0.5; } return s; }\n`;
    const bake = H + NO + `uniform float z; void main(){ vec3 p=vec3(q.x*1.14,q.y*.80,z*.80); const float t=14.0; vec3 pn=vec3(p.x*cos(.7)-p.z*sin(.7),p.y,p.x*sin(.7)+p.z*cos(.7));
  float pr=0.56*pow(max(1.0-p.x*p.x,0.0),0.8)+0.004, rho=length(p.yz)/pr, n1=fb(pn*3.1+vec3(0,0,t*0.10),5), f=(1.0-rho)*min(1.0,pr*2.6+0.45)-(n1-0.5)*0.46;
  float rg=clamp(1.0-2.3*abs(2.0*fb(pn*5.2+n1*2.4,5)-0.95),0.0,1.0); rg=rg*rg*(0.35+0.65*rg); float lane=smoothstep(0.34,0.60,fb(pn*2.4+vec3(3.0,8.0,1.0)+n1*0.8,4)), shl=smoothstep(-0.22,0.26,f)*(0.16+0.95*smoothstep(0.42,0.06,f));
  float dn=abs(p.x)>1.12||rho>2.6?0.0:shl*(0.03+2.9*rg*(0.10+lane)+0.10*lane*lane), n2=fb(pn*1.7+vec3(4.0,1.0,t*0.05),3);
  o=vec4(sqrt(clamp(dn/3.2,0.0,1.0)),rg,smoothstep(0.42,0.66,n2),smoothstep(0.56,0.70,fb(pn*2.3+9.0,3))*0.75); }`;
    const draw = H + `uniform sampler3D V; uniform sampler2D G; uniform mat3 B; uniform vec3 C; uniform vec4 P; uniform vec3 M; uniform vec4 L; uniform float E, hs, fl; uniform vec2 pv;
  float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
  void main(){ vec2 s=q*hs; vec2 d=s-P.xy; float r=length(d)+1e-4, cav=1.0, glow=0.0;
    if(P.z>0.001){ float fa=max(0.0,1.0-r/.62); fa*=fa; float pu=.55*P.z*fa; float ang=.9*P.z*fa; vec2 n=d/r; n=vec2(n.x*cos(ang)-n.y*sin(ang),n.x*sin(ang)+n.y*cos(ang)); s=P.xy+n*max(r-pu,0.0)-pv*fa; cav=mix(1.0,smoothstep(.12,.56,r),min(1.0,P.z*1.15)); glow=P.z*fa*(1.0-fa)*2.2; }
    vec3 rd=normalize(vec3(s,-3.6)); vec3 v=B*rd, ro=B*(vec3(0,0,3.6)-C)/A_;
    float bb=dot(ro,v),cc=dot(ro,ro)-1.56,di=bb*bb-cc; if(di<=0.0){o=vec4(0);return;} float sq=sqrt(di),t0=-bb-sq,dt=2.0*sq/40.0; vec3 c=vec3(0),T=vec3(1); float j=h(gl_FragCoord.xy);
    for(int i=0;i<40;i++){ vec3 p=ro+v*(t0+dt*(float(i)+j)); if(abs(p.x)>1.13||max(abs(p.y),abs(p.z))>.79) continue; float a=fl*(1.0-.55*p.x*p.x), ca=cos(a),sa=sin(a); vec3 g=vec3(p.x,p.y*ca-p.z*sa,p.y*sa+p.z*ca);
      vec4 w=texture(V,vec3(g.x/1.14,g.yz/.80)*.5+.5); float dn=w.r*w.r*3.2*cav, rg=w.g;
      float pr=0.56*pow(max(1.0-p.x*p.x,0.0),0.8)+0.004, rho=length(p.yz)/pr, f=(1.0-rho)*min(1.0,pr*2.6+0.45), an=atan(p.z,p.y)+1.5707963; an=an>3.14159265?an-6.2831853:an;
      float gy_=0.0; if(abs(p.x)<.40&&abs(an)<.40){ vec2 gu=vec2(((p.x/UW_+.5)*(L.z-L.x)+L.x)/420.0,((an/PH_+.5)*(L.w-L.y)+L.y)/150.0); gy_=smoothstep(.30,.70,textureLod(G,gu,0.0).r)*smoothstep(.30,.12,f)*smoothstep(-.12,-.02,f)*cav; }
      dn*=1.0-.62*smoothstep(.56,.34,abs(p.x))*smoothstep(.56,.34,abs(an))*(1.0-gy_);
      vec3 col=mix(vec3(0.20,0.10,1.0),vec3(0.80,0.14,0.86),w.b); col=mix(col,vec3(0.16,0.72,1.10),w.a); col=mix(col,vec3(1.1,1.0,1.1),rg*rg*0.62);
      vec3 e=col*dn*E*(1.0+glow)*(1.0+0.5*smoothstep(0.3,-0.6,rho-1.0))*(0.80+0.75*smoothstep(-0.2,0.95,p.x))+vec3(.86,.80,1.16)*gy_*(.30+1.5*rg)*M.x;
      c+=T*e*dt*1.35; T*=exp(-dn*dt*vec3(2.6,3.3,2.0)*1.5); }
    c*=M.y; c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1.0/2.4))-.055,step(vec3(.0031308),c)); float al=(1.0-dot(T,vec3(.333)))*M.z; o=vec4(min(c,vec3(1.0)),clamp(al,0.0,1.0)); }`.replace(/A_/g, ORB2_A.toFixed(3)).replace(/UW_/g, ORB2_UW.toFixed(3)).replace(/PH_/g, ORB2_PH.toFixed(3));
    const mk = fs => { const p = g.createProgram(); for(const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, fs]]){ const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); g.attachShader(p, h); } g.bindAttribLocation(p, 0, "p"); g.linkProgram(p); const U = {}; p.u = n => n in U ? U[n] : (U[n] = g.getUniformLocation(p, n)); return p; };
    this.px = g.getExtension("KHR_parallel_shader_compile"); this.pb = mk(bake); this.pd = mk(draw); this.wait = 1; this.ok = true; },
  // called each frame until the programs are built; never blocks where the browser can build in the background
  ready(){ const g = this.g, P = [this.pb, this.pd]; if(this.px && !P.every(p => g.getProgramParameter(p, this.px.COMPLETION_STATUS_KHR))) return false; this.wait = 0;
    if(!P.every(p => g.getProgramParameter(p, g.LINK_STATUS))){ console.warn("FFU nebula", g.getProgramInfoLog(this.pb), g.getProgramInfoLog(this.pd)); this.ok = false; return false; }
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    this.V = g.createTexture(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_3D, this.V); g.texStorage3D(g.TEXTURE_3D, 1, g.RGBA8, this.NX, this.NY, this.NZ); for(const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(g.TEXTURE_3D, k, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MAG_FILTER, g.LINEAR); this.fb = g.createFramebuffer();
    const m = new Uint8Array(420*150); for(const y in ORB2_GL){ const r = ORB2_GL[y]; for(let i = 0; i + 1 < r.length; i += 2) m.fill(255, y*420 + r[i], y*420 + r[i+1]); }
    // soften the letters a little, so the gas inside them glows instead of printing
    let a = Float32Array.from(m); for(let n = 0; n < 3; n++){ const b = new Float32Array(a.length); for(let y = 2; y < 148; y++) for(let x = 2; x < 418; x++){ const i = y*420 + x; b[i] = (a[i]*2 + a[i-1] + a[i+1] + a[i-420] + a[i+420] + a[i-2]*.5 + a[i+2]*.5 + a[i-840]*.5 + a[i+840]*.5)/8; } a = b; }
    const G = g.createTexture(); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, G); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.R8, 420, 150, 0, g.RED, g.UNSIGNED_BYTE, Uint8Array.from(a)); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    return true; },
  // a few slices per frame, so it never causes a hitch
  bake(n){ const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.viewport(0, 0, this.NX, this.NY); g.useProgram(this.pb); g.disable(g.BLEND);
    for(let i = 0; i < n && this.layer < this.NZ; i++, this.layer++){ g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, this.V, 0, this.layer); g.uniform1f(this.pb.u("z"), (this.layer + .5)/this.NZ*2 - 1); g.drawArrays(g.TRIANGLES, 0, 3); }
    g.bindFramebuffer(g.FRAMEBUFFER, null); },
  // Jan 1: build it a little per frame while the jump plays, then draw it once unseen, so nothing is left to do when the ball lands
  get done(){ return this.ok === false || this.warmed === true; },
  warm(R){ if(this.done) return; this.paint(this.wx ||= document.createElement("canvas").getContext("2d"), 8, 8, R, [1,0,0,0,1,0,0,0,1], [0,0,0], 40, 1, 1, null, 0); if(this.ok && this.layer >= this.NZ){ this.warmed = true; this.age = 1; } },
  // m: ball-to-view rotation (rows), c: its centre, both in ball-radius units
  paint(ctx, cx, cy, R, m, c, t, al, grow, ptr, dt){ if(this.ok === null) this.init(); if(!this.ok) return; if(this.wait && !this.ready()) return; if(this.layer < this.NZ){ this.bake(8); if(this.layer < this.NZ) return; }
    this.age = Math.min(1, (this.age || 0) + dt/.8); al *= this.age*this.age*(3 - 2*this.age);   // gas that is ready late comes up softly instead of popping in
    const f = Math.min(1, dt*9); if(ptr){ const px = (ptr.x - cx)/R, py = (cy - ptr.y)/R, near = Math.hypot(px, py) < 1.5 ? 1 : 0; if(this.k < .03){ this.x = px; this.y = py; } const ox = this.x, oy = this.y; this.x += (px - ox)*Math.min(1, dt*14); this.y += (py - oy)*Math.min(1, dt*14); this.vx += ((this.x - ox)*4 - this.vx)*f; this.vy += ((this.y - oy)*4 - this.vy)*f; this.k += (near*ptr.k - this.k)*Math.min(1, dt*11); }
    else { this.k *= Math.exp(-1.7*dt); this.vx *= Math.exp(-3*dt); this.vy *= Math.exp(-3*dt); }
    const g = this.g, hs = .92, S = Math.max(8, Math.min(560, Math.round(2*hs*R*Math.min(1, 1.35/(window.devicePixelRatio || 1) + .25)))), p = this.pd; if(this.cv.width !== S){ this.cv.width = this.cv.height = S; }
    g.viewport(0, 0, S, S); g.useProgram(p); g.uniform1i(p.u("V"), 0); g.uniform1i(p.u("G"), 1); g.uniform1f(p.u("hs"), hs); g.uniform1f(p.u("fl"), .34*Math.sin((t - 40)*.13) + .05*(t - 40 > 0 ? Math.sin((t - 40)*.31) : 0)); g.uniform1f(p.u("E"), ORB2_GAS.E);
    g.uniformMatrix3fv(p.u("B"), false, m); g.uniform3f(p.u("C"), c[0], c[1], c[2]); g.uniform4f(p.u("P"), this.x, this.y, this.k, 0); const q = v => Math.max(-.22, Math.min(.22, v)); g.uniform2f(p.u("pv"), q(this.vx), q(this.vy)); g.uniform3f(p.u("M"), ORB2_GAS.L, ORB2_GAS.gain*al, ORB2_GAS.a*al); g.uniform4f(p.u("L"), ORB2_GB[0], ORB2_GB[1], ORB2_GB[2], ORB2_GB[3]);
    g.clearColor(0,0,0,0); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3); const w = 2*hs*R*grow; ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; ctx.drawImage(this.cv, cx - w/2, cy - w/2, w, w); }};
const ORB2_GAS = {E:1.05, L:1.5, gain:1, a:.92};
function orb6Build(size){
  let sd0 = 77; const Math = {}; for(const k of Object.getOwnPropertyNames(globalThis.Math)) Math[k] = globalThis.Math[k]; Math.random = () => (sd0 = (sd0*16807) % 2147483647)/2147483647;   // seeded: the same sky of stars the film ends on

  const N = Math.round(Math.max(1000, Math.min(2600, size*5.2))), P = [], pick = a => a[Math.floor(Math.random()*a.length)];
  const add = o => { const a = Math.random()*ORB2_TAU, r = 1.6 + Math.random()*1.8; o.sx = Math.cos(a)*r; o.sy = -1.4 + Math.random()*2.8; o.sz = Math.sin(a)*r; o.ph = Math.random()*ORB2_TAU; o.tw = .6 + Math.random()*.9; o.ox = o.oy = o.vx = o.vy = 0; o.q = Math.random(); P.push(o); return o; };
  const ns = Math.max(1100, Math.round(N*.62));
  for(let i = 0; i < ns; i++){ const y = 1 - 2*(i+.5)/ns, r = Math.sqrt(1-y*y), th = i*2.399963;
    add({k:0, x:Math.cos(th)*r, y, z:Math.sin(th)*r, d:(y+1)*.25 + Math.random()*.12, c: y > .35 ? "#8FEAF5" : y < -.35 ? "#7B5CFF" : "#B9A6FF", s:1.5, al:.95}); }
  for(let i = 0, n = Math.round(N*.36); i < n; i++){ const r0 = .08 + .74*Math.sqrt(Math.random()); if(r0 < .26 && Math.random() < .5) continue; const arm = Math.floor(Math.random()*3);
    const o = add({k:1, r0, a0: arm*ORB2_TAU/3 + r0*3.2 + (Math.random()-.5)*.7, w:.55/(.25+r0), y0:(Math.random()-.5)*.5*(1-r0*.7), d:.2 + Math.random()*.35, c: Math.random() < .06 ? "#FFFFFF" : pick(["#F2A9E8","#B9A6FF","#7B5CFF","#E07BFF"]), s:1.8, al:.75});
    // Home hero palette (Dec 11): mostly violet and lavender, some blue, a little soft pink, and now and then an orange-red glimmer
    const hr = Math.random(); o.hc = hr < .36 ? "#B9A6FF" : hr < .56 ? "#8D7BFF" : hr < .7 ? "#7FA2FF" : hr < .8 ? "#9CCBFF" : hr < .9 ? "#E7B6EE" : hr < .975 ? "#F4F1FF" : (o.gl = 1, hr < .9875 ? "#FFB07A" : "#FF8A6E"); }
  for(let i = 0, n = Math.round(N*.1); i < n; i++) add({k:2, r0:1.42 + (Math.random()-.5)*.05, a0:i/n*ORB2_TAU, d:.45 + Math.random()*.25, c:"#3CC4D6", s:1.3, al:.85});
  for(let i = 0, n = Math.round(N*.05); i < n; i++){ const a0 = i/n*ORB2_TAU; if(Math.floor(a0/ORB2_TAU*28) % 2) continue; add({k:3, r0:1.62, a0, d:.55 + Math.random()*.15, c:"#7FDCE8", s:1.2, al:.7}); }
  const lv = [[-1.1,.52],[-1.2,.68],[-1.32,.6]];
  for(let i = 0, n = Math.round(N*.05); i < n; i++){ const l = lv[i%3], a = Math.random()*ORB2_TAU; add({k:4, x:Math.cos(a)*l[1], y:l[0], z:Math.sin(a)*l[1], d:Math.random()*.1, c:"#5A7CFF", s:1.3, al:.75}); }
  for(let i = 0, n = Math.round(N*.05); i < n; i++){ const a = Math.random()*ORB2_TAU, r = 1.15 + Math.random()*.95; add({k:5, x:Math.cos(a)*r, y0:Math.random()*3.2, z:Math.sin(a)*r, d:.4 + Math.random()*.3, c:"#C9D2DB", s:1.1, al:.35}); }
  // Home hero only (Dec 11): a few small satellites, each on its own slow orbit
  [[1.5, .38, 0, .95, .32], [1.68, -.55, 2.1, .6, .22], [1.84, .9, 4.2, .41, .3], [1.58, -.16, 1.1, .3, .18]].forEach(([r0, inc, a0, w, ecc]) => add({k:8, r0, inc, a0, w, ecc, d:.7, c:"#E6F7FF", s:3.2, al:1}));
  // football: pointed spheroid of star particles, laces raised on top, a stripe near each tip, FFU on the far side
  // ---- the FFU football (Dec 31): a star cluster with its own nebula. Nothing solid: stars stream slowly round the long axis, and
  // the shape, the laces and the name are only where they gather. Seeded, so it is the same cluster the intro film ends on.
  const A = ORB2_A, B = .56, prof = u => B*Math.pow(Math.max(0, 1 - u*u), .8), H6 = Math.PI*1.5, HL = H6 - .84;
  let sd6 = 20261231; const r6 = () => { sd6 = sd6 + 0x6D2B79F5 | 0; let q = Math.imul(sd6 ^ sd6 >>> 15, 1 | sd6); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0)/4294967296; };
  const g6 = () => Math.sqrt(-2*Math.log(1 - r6()))*Math.cos(ORB2_TAU*r6()), mag = (al, lo, hi) => Math.min(hi, lo*Math.pow(1 - r6(), -1/al));
  const f6 = (u, phi, l, kind, s, al, c, w) => add({k:6, u, phi, l, kind, w:w || 0, x:0, y:0, z:0, d:.3 + r6()*.3, s, al, c, mx:0});
  const COL6 = ["#F4F6FF","#D9CEFF","#B9A6FF","#8D7BFF","#7FA2FF","#E7A6F2","#8FE3F2"], pc = () => { const q = r6(); return COL6[q < .22 ? 0 : q < .44 ? 1 : q < .66 ? 2 : q < .80 ? 3 : q < .88 ? 4 : q < .96 ? 5 : 6]; };
  // the body: clumped like a real cluster, thickest at the skin, thinning into a loose halo
  for(let made = 0; made < 1500;){ const u = r6()*2 - 1; if(r6() > prof(u)/B*.92 + .08) continue; const phi = r6()*ORB2_TAU, cl = .5 + .5*Math.sin(u*8 + 2.2*Math.sin(phi*2 + 1))*Math.sin(phi*3 + u*5); if(r6() > .30 + .85*cl*cl) continue;
    const l = 1.01 - Math.abs(g6())*.17 + (r6() < .10 ? -Math.log(1 - r6())*.13 : 0), m = mag(1.45, .0046, .0225);
    f6(u, phi, Math.max(.1, l), 0, m, .26 + .5*r6()*r6(), pc(), (.035 + .05*(1 - Math.abs(u)))*(.8 + .4*r6())); made++; }
  // the points of the ball: short sprays of stars that keep the football's ends readable without drawing an outline
  for(let i = 0; i < 230; i++){ const sg = i%2 ? 1 : -1; f6(sg*(1 - .24*Math.pow(r6(), 1.5)), r6()*ORB2_TAU, 1 + g6()*.05, 0, mag(1.6, .0055, .020), .35 + .4*r6(), pc(), .05); }
  // stripes and laces: denser streams, still loose
  for(let i = 0; i < 250; i++){ const sg = i%2 ? 1 : -1; f6(sg*(.66 + g6()*.0055), r6()*ORB2_TAU, 1.01 + g6()*.006, 2, mag(1.8, .0052, .013), .60, r6() < .6 ? "#F4F6FF" : "#D9CEFF", .06); }
  for(let i = 0; i < 280; i++){ const j = i%8; f6(-.27 + .54*j/7 + g6()*.0032, HL + (r6()*2 - 1)*.19, 1.03 + g6()*.006, 1, mag(1.9, .0056, .0125), .66, r6() < .7 ? "#F4F6FF" : "#D9CEFF"); }
  for(let i = 0; i < 80; i++) f6((r6()*2 - 1)*.34, HL + g6()*.007, 1.02, 1, mag(1.9, .0052, .011), .42, "#F4F6FF");
  // the name: stars packed inside the brand letters, tightest along their edges
  { const X0 = ORB2_GB[0], Y0 = ORB2_GB[1], X1 = ORB2_GB[2], Y1 = ORB2_GB[3], inn = (x, y) => { const r = ORB2_GL[Math.round(y)]; if(!r) return false; for(let i = 0; i + 1 < r.length; i += 2) if(x >= r[i] && x < r[i+1]) return true; return false; }, st = 5.6;
    for(let y = Y0 + 1.6; y < Y1; y += st) for(let x = X0 - st + (Math.round((y - Y0)/st)%2)*st/2; x < X1 + st; x += st){ let bx = x + (r6() - .5)*3.0, by = y + (r6() - .5)*2.6; if(!inn(bx, by) || !inn(bx + 2.2, by) || !inn(bx - 2.2, by)) continue;
      const ed = !inn(bx + 5, by) || !inn(bx - 5, by) || !inn(bx, by + 5) || !inn(bx, by - 5);
      f6(((bx - X0)/(X1 - X0) - .5)*ORB2_UW, H6 + ((by - Y0)/(Y1 - Y0) - .5)*ORB2_PH, 1.02, 3, (ed ? .0112 : .0105)*(.70 + .60*r6()), ed ? .74 : .22 + .42*r6()*r6(), r6() < .82 ? "#FFFFFF" : "#E2D8FF"); } }
  return P;
}
// where the ball sits and how it hangs at clock t (angles in radians, offsets in ball-radius units); the film uses the same numbers
const orb2Pose = t => { const s = t - 40; return {x: Math.PI + .30 + .11*Math.sin(s*.33 + .4) + .05*Math.sin(s*.19 + 2), z: .20 + .075*Math.sin(s*.27 + 1.1), y: .10 + .27*Math.sin(s*.36 - .3) + .08*Math.sin(s*.17 + 1), dx: .035*Math.sin(s*.29), dy: .030*Math.sin(s*.41 + .7) - .010, dz: .05*Math.cos(s*.29)}; };
const orb2Mat = (x, z, y) => { const cx = Math.cos(x), sx = Math.sin(x), cz = Math.cos(z), sz = Math.sin(z), cy = Math.cos(y), sy = Math.sin(y);
  return [cy*cz, -cy*sz*cx + sy*sx, cy*sz*sx + sy*cx,  sz, cz*cx, -cz*sx,  -sy*cz, sy*sz*cx + cy*sx, -sy*sz*sx + cy*cx]; };
const orb2Ss = (x, a, b) => { x = Math.max(0, Math.min(1, (x - a)/(b - a))); return x*x*(3 - 2*x); };
// how much of a star shows: the near side leads, the far side glimmers through, and the stream dims as it passes under the name and laces
const orb2Face = (p, phi, fr) => { if(p.kind) return p.kind === 3 ? fr*fr : p.kind === 1 ? .06 + .94*fr : .10 + .78*fr;
  let d = (phi - Math.PI*1.5) % ORB2_TAU; if(d > Math.PI) d -= ORB2_TAU; else if(d < -Math.PI) d += ORB2_TAU; const u = Math.abs(p.u);
  const nm = (1 - orb2Ss(u, .34, .47))*(1 - orb2Ss(Math.abs(d), .32, .46)), lc = (1 - orb2Ss(u, .33, .42))*(1 - orb2Ss(Math.abs(d + .84), .20, .30));
  return (.26 + .74*fr)*(1 - .93*nm*fr)*(1 - .70*lc*fr); };
// arrivals: how far along its way out a piece is (0 in the burst, 1 in its orbit), always slowing and never turning back. Per kind: first start, spread, seconds, how far round it curves
const orb6In = (t, d, n) => { const u = Math.max(0, Math.min(1, (t - d)/n)); return 1 - Math.pow(1 - u, 3); };
const ORB6_IN = {0:[0, .45, 1.9, .5], 1:[0, .3, 1.5, 1.2], 2:[.1, 1.3, 2.2, 1.5], 3:[.2, 1.3, 2.2, 1.3], 4:[0, 0, 1, 0], 5:[.1, .7, 2.2, 0], 6:[0, 0, 1, 0], 8:[.3, .6, 2.7, 1.9]};
let ORB2_GLOWC = null; const orb2Glow = () => { if(ORB2_GLOWC) return ORB2_GLOWC; const c = ORB2_GLOWC = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d"), q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, "rgba(255,255,255,1)"); q.addColorStop(.18, "rgba(214,200,255,.55)"); q.addColorStop(.5, "rgba(140,110,255,.14)"); q.addColorStop(1, "rgba(110,80,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 32, 32); return c; };
function orb6Frame(now){
  const cv = $("orb"); this.cv = cv;
  const dt = Math.min(.05, (now - this.last)/1000); this.last = now;
  if(!cv){ this.raw = 0; this.phase = 0; return; }   // off screen: the next ball forms fresh
  // Dec 12 speed pass: a ball scrolled out of view costs nothing (its clock keeps running, so it picks up where it would be),
  // and a device that can't hold the frame rate draws the ball at a lower resolution instead of stuttering
  if(cv !== ORB2_VIS.cv) ORB2_VIS.watch(cv);
  if(!ORB2_VIS.on || scrollingNow() || (cv._hero && document.body.classList.contains("ffuhyper") && !JUMP.fall(cv, now))){ if(!this.reduce) this.t += dt*(cv._hero ? ORB2_HCALM : ORB2_CALM); return; }
  const zk = cv.closest(".hero1") ? window.SNAPK || 1 : 1, dpr = Math.min((cv.clientWidth >= 300 ? (ORB2_Q.q < .85 ? 1.5 : 2) : 1.75)*zk, 3, (cv.closest(".hero1") ? Math.max(1.5, window.devicePixelRatio || 1) : window.devicePixelRatio || 1)*zk), size = cv.clientWidth, W = Math.round(size*dpr), H = Math.round(cv.clientHeight*dpr);
  if(!W || !H) return;
  if(JUMP.bare && JUMP.fall(cv, now)) return;
  if(cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
  const ctx = cv.getContext("2d"), red = this.reduce, TAU = ORB2_TAU;
  // calm pace (Dec 10): the ball drifts; time runs at a fraction of real time, quickening only while it thinks or answers
  // the Home hero (Dec 11): slower still, no glass (the star shell keeps its form), a calmer palette, small satellites on their own slow orbits
  if(cv._hero === undefined){ cv._login = !!cv.closest(".hero1"); cv._hero = cv._login || !!cv.closest(".hh3"); }
  const hero = cv._hero, CALM = hero ? ORB2_HCALM : ORB2_CALM, SPIN = hero ? ORB2_HSPIN : ORB2_SPIN;
  // the hero glides (Dec 11 pm): a tap or spin eases its pace up and back down instead of lurching
  let bo = this.boost; if(hero){ this.hb = (this.hb || 0) + (this.boost - (this.hb || 0))*Math.min(1, dt*.8); bo = this.hb; }
  if(!red) this.t += dt*(CALM + (1 - CALM)*Math.min(1, this.think + bo));
  const t = this.t, mode = this.mode, target = mode === "out" ? 0 : 1;
  if(red) this.raw = target; else this.raw += Math.sign(target - this.raw)*Math.min(Math.abs(target - this.raw), dt/(mode === "out" ? 1.1 : 1.5));
  const ph = mode === "out" ? this.raw : orb2Ease(this.raw); this.phase = ph;
  this.think += ((mode === "think" ? 1 : 0) - this.think)*Math.min(1, dt*3);
  this.pulse *= Math.pow(.03, dt);
  if(!this.drag){ this.vel += (.0045*SPIN*(1 + this.think*2 + bo*7 + (1 - ph)*3) - this.vel)*Math.min(1, dt*1.5); if(!red) this.rot += this.vel*dt*60;
    // hero (Dec 20): let go and the ball rolls back to its seat on a soft spring, one gentle sway past and home, like a moon settling into orbit
    if(hero && !red){ const tv0 = this.tv || 0; this.tv = tv0 + (-(this.tilt + .28)*4.2 - tv0*2.5)*dt; this.tilt += this.tv*dt; }
    else this.tilt += (-.28-this.tilt)*Math.min(1, dt*1.2); }
  else this.tv = 0;
  const th = this.think, cx = W/2, cy = H*.47, R = Math.min(W,H)*.235, sk = size < 200 ? .85 : 1;
  ctx.setTransform(1,0,0,1,0,0); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.clearRect(0,0,W,H);
  if(ph <= .001) return;
  // signing in (Jan 1): everything falls into the middle, slowly at first and then all at once, turning a little as it goes
  const fa = JUMP.fall(cv, now), pull = u => { u = Math.max(0, Math.min(1, u)); return 1 - Math.pow(u, 2.6); }, fs = pull(fa); if(fa >= 1) return;
  // the graphics chip has the stars now (jump.js): this canvas keeps only its gas and rings, drawn once and shrunk by the browser itself
  const gone = fa && JUMP.has, pick = fa && JUMP.want ? [] : null;
  if(!fa) this.fallSlow = 0; else if(dt > .024) this.fallSlow++;   // a slow phone draws the fall without the trails
  if(fa && !gone){ ctx.translate(cx, cy); ctx.scale(fs, fs); ctx.translate(-cx, -cy); }
  // coming out of hyperspeed (Jan 1): the football lands first, and everything that circles it flies out of the burst and curves into its own orbit
  const AR = hero && !cv._login && !red ? JUMP.arrive(dt) : 9, arr = AR < 5, HV = arr ? orb6In(AR, .7, 2.1) : 1;
  let g = ctx.createRadialGradient(cx,cy,R*.1,cx,cy,R*2.1);
  g.addColorStop(0,`rgba(123,92,255,${(.34*ph*(1+th*.7)).toFixed(3)})`); g.addColorStop(.45, hero ? `rgba(90,70,200,${(.08*ph).toFixed(3)})` : `rgba(60,196,214,${(.09*ph).toFixed(3)})`); g.addColorStop(1,"rgba(11,17,24,0)");
  ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
  if(hero){ g = ctx.createRadialGradient(cx - R*.12, cy - R*.15, 0, cx, cy, R*1.08); g.addColorStop(0, `rgba(232,224,255,${(.2*ph).toFixed(3)})`); g.addColorStop(.3, `rgba(165,140,255,${(.12*ph).toFixed(3)})`);
    g.addColorStop(.75, `rgba(95,72,220,${(.1*ph).toFixed(3)})`); g.addColorStop(1, "rgba(60,40,180,0)");
    ctx.fillStyle = g; ctx.fillRect(cx - R*1.1, cy - R*1.1, R*2.2, R*2.2); }
  // HUD rings draw themselves on as the ball forms (Dec 12: the Dyson lattice is gone, the hero keeps these quieter rings)
  ctx.save(); ctx.translate(cx,cy); ctx.strokeStyle = "#3CC4D6"; ctx.lineWidth = dpr; const hq = (hero ? .6 : 1)*HV, hs = .45 + .55*HV; if(arr) ctx.scale(hs, hs);
  ctx.globalAlpha = .5*ph*hq; ctx.setLineDash([2*dpr,6*dpr]); ctx.beginPath(); ctx.arc(0,0,R*1.8,t*.15,t*.15+Math.PI*1.3*ph); ctx.stroke();
  ctx.setLineDash([]); ctx.globalAlpha = .32*ph*hq; ctx.beginPath(); ctx.arc(0,0,R*1.92,-t*.22,-t*.22+.9*ph); ctx.stroke(); ctx.beginPath(); ctx.arc(0,0,R*1.92,-t*.22+Math.PI,-t*.22+Math.PI+.5*ph); ctx.stroke();
  ctx.beginPath(); for(let i = 0; i < 60*ph; i++){ if(i%5 === 0) continue; const a = i/60*TAU + t*.04; ctx.moveTo(Math.cos(a)*R*2.02, Math.sin(a)*R*2.02); ctx.lineTo(Math.cos(a)*(R*2.02+3*dpr), Math.sin(a)*(R*2.02+3*dpr)); }
  ctx.globalAlpha = .18*ph*hq; ctx.stroke();
  ctx.beginPath(); for(let i = 0; i < 60*ph; i += 5){ const a = i/60*TAU + t*.04; ctx.moveTo(Math.cos(a)*R*2.02, Math.sin(a)*R*2.02); ctx.lineTo(Math.cos(a)*(R*2.02+6*dpr), Math.sin(a)*(R*2.02+6*dpr)); }
  ctx.globalAlpha = .45*ph*hq; ctx.stroke();
  if(th > .02 && !hero){ ctx.strokeStyle = "#B9A6FF"; ctx.lineWidth = 2*dpr; ctx.globalAlpha = .8*th;
    ctx.beginPath(); ctx.arc(0,0,R*1.2,t*4,t*4+1.1); ctx.stroke(); ctx.beginPath(); ctx.arc(0,0,R*1.2,t*4+Math.PI,t*4+Math.PI+1.1); ctx.stroke(); }
  ctx.restore();
  const ga = hero ? 0 : .3*ph, Rg = R*1.1;
  if(!hero){ g = ctx.createRadialGradient(cx - R*.3, cy - R*.35, R*.1, cx, cy, Rg); g.addColorStop(0,`rgba(46,58,130,${(.3*ga).toFixed(3)})`); g.addColorStop(1,`rgba(6,8,26,${(.6*ga).toFixed(3)})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Rg, 0, TAU); ctx.fill(); }
  if(fa) ctx.setTransform(1,0,0,1,0,0);
  const cr = Math.cos(this.rot), sr = Math.sin(this.rot), ct = Math.cos(this.tilt), st = Math.sin(this.tilt);
  // a resting mouse lets go too (Dec 20): half a second after the pointer stops moving its push fades, and the stars circle home
  const pw = this.drag || !this.ptr ? 1 : Math.max(0, Math.min(1, 1 - (now - (this.ptrAt || now) - 500)/600));
  const ptr = this.ptr && pw > 0 ? {x:this.ptr.x*W, y:this.ptr.y*H} : null, rad = R*.62;
  if(ptr){ if(this.pp){ const k = Math.min(1, dt*18); this.pvx += ((ptr.x-this.pp.x)/Math.max(dt,.001) - this.pvx)*k; this.pvy += ((ptr.y-this.pp.y)/Math.max(dt,.001) - this.pvy)*k; } this.pp = {x:ptr.x, y:ptr.y}; }
  else { this.pp = null; this.pvx *= .8; this.pvy *= .8; }
  const shock = this.shock ? {x:this.shock.x*W, y:this.shock.y*H} : null, srad = R*1.9; this.shock = null;
  const pvx = this.pvx, pvy = this.pvy, pr = hero ? 1 : 1 + this.pulse*.12 + th*.025*Math.sin(t*9);
  // hero: the whole cluster sits on its own randomly tilted axis (new each visit) that precesses very slowly, like a galaxy seen in space
  if(cv._login) cv._ori = {z:0, x:0, p:0};
  if(hero && !cv._ori){ const rs = Math.random() < .5 ? -1 : 1; cv._ori = {z:(Math.random()*2 - 1)*.65, x:rs*(.25 + Math.random()*.5), p:Math.random()*TAU}; }
  const ori = cv._ori, oz = hero && !cv._login ? ori.z + Math.sin(t*.031 + ori.p)*.14 : 0, ox = hero && !cv._login ? ori.x + Math.sin(t*.023 + ori.p*1.7)*.1 : 0,
    coz = Math.cos(oz), soz = Math.sin(oz), cox = Math.cos(ox), sox = Math.sin(ox);
  const c1 = Math.cos(.42), s1 = Math.sin(.42), c2 = Math.cos(-.22), s2 = Math.sin(-.22);
  // the football floats: a slow roll, sway and drift that never settles into a loop you can see, and never turns its name away.
  // A spin or a fling carries it round a little, then it swings home
  if(!red){ this.fy = ((this.fy || 0) + (this.vel - .0045*SPIN)*dt*60*.55)*Math.exp(-dt*(this.drag ? .25 : .9)); this.fy = Math.max(-.95, Math.min(.95, this.fy)); }
  const q6 = orb2Pose(t), fyw = q6.y + (this.fy || 0), M6 = orb2Mat(q6.x, q6.z, fyw), dxw = q6.dx, bob = q6.dy, dzw = q6.dz;
  const L0 = -.45, L1 = .62, L2 = .64, Ln = Math.hypot(L0, L1, L2), Q = this.qs = (this.qs ?? ORB2_Q.q) + (ORB2_Q.q - (this.qs ?? ORB2_Q.q))*Math.min(1, dt*1.5);   // a slower device lets stars go gradually
  ctx.globalCompositeOperation = "lighter";
  { const V6 = M6.slice(), a = [0,1,2], y6 = a.map(i => M6[3+i]*ct - M6[6+i]*st), z6 = a.map(i => M6[3+i]*st + M6[6+i]*ct); V6.splice(3, 6, ...y6, ...z6);
    ORB2_NEB.paint(ctx, cx, cy, R, V6, [dxw, bob*ct - dzw*st, bob*st + dzw*ct], t, ph*ph, gone ? 1 : Math.max(.001, fs), ptr ? {x:ptr.x, y:ptr.y, k:pw} : null, dt); ctx.globalCompositeOperation = "lighter"; }
  if(gone){ ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; JUMP.shrink(cv, now); return; }
  let lastC = ""; const GLOW = orb2Glow();
  for(const p of this.P6){
    const thin = p.k === 1 || p.k === 5 ? Math.min(1, (Q + .06 - p.q)/.06) : 1; if(thin <= 0) continue;
    if(hero ? p.k === 4 : p.k === 8) continue;
    let e = (ph*1.5 - p.d)/.5; if(e <= 0) continue; if(e > 1) e = 1; e = e*e*(3-2*e);
    let x, y, z, col = hero && p.k === 1 ? p.hc : p.c, a0 = thin;
    const k = p.k, V = arr && k !== 6 ? orb6In(AR, ORB6_IN[k][0] + ORB6_IN[k][1]*p.q, ORB6_IN[k][2]) : 1, lag = (1 - V)*ORB6_IN[k][3]; if(V <= 0) continue;
    if(k === 6){
      const phi = p.phi + p.w*(t - 40), rr = .56*Math.pow(Math.max(0, 1 - p.u*p.u), .8)*p.l, cph = Math.cos(phi), sph = Math.sin(phi), bx6 = p.u*ORB2_A, by6 = cph*rr*ORB2_A, bz6 = sph*rr*ORB2_A;
      const qx = M6[0]*bx6 + M6[1]*by6 + M6[2]*bz6 + dxw, qy = M6[3]*bx6 + M6[4]*by6 + M6[5]*bz6 + bob, qz = M6[6]*bx6 + M6[7]*by6 + M6[8]*bz6 + dzw;
      x = qx*cr - qz*sr; z = qx*sr + qz*cr; y = qy;
      const nz = (M6[3]*0 + M6[4]*cph + M6[5]*sph)*st + (M6[7]*cph + M6[8]*sph)*ct, fr = Math.max(0, Math.min(1, nz*3 + .35));
      a0 = orb2Face(p, phi, fr); if(a0 < .01) continue;
    }
    else if(k === 0){ x = p.x*pr; y = p.y*pr; z = p.z*pr; if(hero) col = p.y > .35 ? "#C9BCFF" : p.y < -.35 ? "#8470FF" : "#B3A2FF"; }
    else if(k === 1){ const a = p.a0 - lag + t*p.w*(1+th*2.5)*(hero ? .5 : 1); x = Math.cos(a)*p.r0; z = Math.sin(a)*p.r0; y = hero ? p.y0 : p.y0 + Math.sin(t*.9+p.ph)*.06; }
    else if(k === 2){ const a = p.a0 - lag + orb2Kep(t*.35*(1+th)*(hero ? .5 : 1), .5), rx = Math.cos(a)*p.r0, rz = Math.sin(a)*p.r0; x = rx; y = rz*s1; z = rz*c1; }
    else if(k === 3){ const a = p.a0 + lag - orb2Kep(t*.2 + 1.3, .38), rx = Math.cos(a)*p.r0, rz = Math.sin(a)*p.r0; x = rx*c2; y = rx*s2; z = rz; }
    else if(k === 4){ x = p.x; y = p.y; z = p.z; }
    else if(k === 8){ const a = p.a0 - lag + orb2Kep(t*p.w*(1 + th), p.ecc), ox = Math.cos(a)*p.r0, oz = Math.sin(a)*p.r0, yy = oz*Math.sin(p.inc), zz = oz*Math.cos(p.inc), nd = p.a0*.7, cn = Math.cos(nd), sn = Math.sin(nd); x = ox*cn + zz*sn; y = yy; z = -ox*sn + zz*cn; }
    else { x = p.x; z = p.z; y = ((p.y0 + t*.05*p.tw) % 3.2) - 1.6; }
    if(V < 1){ x *= V; y *= V; z *= V; if(k === 2 || k === 3) y += p.sy*V*(1 - V); }
    if(hero && k !== 6){ const x0 = x*coz - y*soz, y0 = x*soz + y*coz; x = x0; y = y0*cox - z*sox; z = y0*sox + z*cox; }
    if(e < 1){ const qq = (1-e)*2.2, cq = Math.cos(qq), sq = Math.sin(qq), scx = p.sx*cq - p.sz*sq, scz = p.sx*sq + p.sz*cq;
      x = scx + (x-scx)*e; y = p.sy + (y-p.sy)*e; z = scz + (z-scz)*e; }
    const x1 = x*cr + z*sr, z1 = -x*sr + z*cr, y1 = y*ct - z1*st, z2 = y*st + z1*ct;
    const f = 3.6/(3.6 - (z2 > 2.4 ? 2.4 : z2 < -3 ? -3 : z2));
    let sx = cx + x1*R*f, sy = cy - y1*R*f;
    if(k !== 4 && !red && (ptr || shock || p.vx || p.vy || p.ox || p.oy)){
      const px = sx + p.ox, py = sy + p.oy;
      if(ptr){ const dx = px-ptr.x, dy = py-ptr.y, d2 = dx*dx + dy*dy;
        if(d2 < rad*rad){ const d = Math.sqrt(d2) || 1, fall = 1 - d/rad, f2 = fall*fall;
          const hp = (hero ? 4000 : 5600)*dpr*f2*dt*pw, hv = (hero ? .12 : .09)*fall*pw; p.vx += dx/d*hp + pvx*hv; p.vy += dy/d*hp + pvy*hv; } }
      if(shock){ const dx = px-shock.x, dy = py-shock.y, d = Math.sqrt(dx*dx + dy*dy) || 1;
        if(d < srad){ const fall = 1 - d/srad; const sf = hero ? 260 : 620; p.vx += dx/d*sf*dpr*fall; p.vy += dy/d*sf*dpr*fall; } }
      // hero (Dec 20): an orbital return. A push sets a star moving (friction soon calms it), while its pull home runs on a shrinking
      // spiral: the offset turns around the star's seat as it closes in, like a moon settling into orbit. Every star is home in ~2 s, nothing can stall
      if(hero){ const fr = Math.exp(-7*dt), lam = 2.3*dt, om = 2.6*dt, ox = p.ox, oy = p.oy; p.vx *= fr; p.vy *= fr;
        p.ox += p.vx*dt - lam*ox + om*oy; p.oy += p.vy*dt - lam*oy - om*ox; }
      else { const kk = 30 + Math.min(120, Math.sqrt(p.ox*p.ox + p.oy*p.oy)/dpr*.6), dmp = 4.6;
        p.vx += (-kk*p.ox - dmp*p.vx)*dt; p.vy += (-kk*p.oy - dmp*p.vy)*dt; p.ox += p.vx*dt; p.oy += p.vy*dt; }
      if(Math.abs(p.ox) + Math.abs(p.oy) < .05 && Math.abs(p.vx) + Math.abs(p.vy) < .5){ p.ox = p.oy = p.vx = p.vy = 0; }
      sx += p.ox; sy += p.oy;
    }
    const depth = Math.max(0, Math.min(1, (z2+1.2)/2.4));
    let a = p.al*e*(hero ? .9 + .1*Math.sin(t*.5*p.tw + p.ph) : .75 + .25*Math.sin(t*3*p.tw + p.ph))*a0;   // hero: a slow shimmer, no flicker
    if(hero && p.gl) a *= .3 + 1.5*Math.pow(Math.max(0, Math.sin(t*.9*p.tw + p.ph)), 14);   // rare warm glimmer: mostly faint, a soft flare now and then
    if(k === 0){ const rim = 1 - Math.min(1, Math.abs(z2)); a *= .32 + .95*rim*rim; }
    else if(k !== 6) a *= .3 + .7*depth;
    if(z2 < 0 && k !== 0 && k !== 4 && k !== 6) a *= 1 - ga*.3;
    const spd = p.vx || p.vy ? Math.abs(p.vx) + Math.abs(p.vy) : 0;
    if(spd > 50) a = Math.min(1, a + spd/1200);
    if(V < 1) a *= k === 2 || k === 3 ? V*V*V : Math.min(1, V*V*2.2);   // the rings gather slowly out of loose stars, so they never show as a line
    if(a < .01) continue;
    const sz = k === 6 ? p.s*R*f*(e < 1 ? 1 + (1-e)*.6 : 1) : p.s*dpr*f*(.7 + .5*depth)*(e < 1 ? 1 + (1-e)*.6 : 1)*sk;
    if(pick) JUMP.pick(pick, p, sx - cx, sy - cy, sz, Math.min(1, a), col, k);
    if(fa){ // each star on its own fall, with a short trail behind it
      if(k === 6 && p.s > .0125 && p.kind !== 3 && fa < .4){ const gs = sz*5.5; ctx.globalAlpha = Math.min(1, a*.45)*(1 - fa*2.5); ctx.drawImage(GLOW, sx - gs/2, sy - gs/2, gs, gs); }
      const u = fa*1.15 - .15*p.q, r0 = pull(u); if(r0 <= .004) continue; const X = sx - cx, Y = sy - cy, zz = sz*(.55 + .45*r0)*(k === 8 ? .45 : 1); a = Math.min(1, a*(1 + 1.1*fa)); if(col !== lastC){ ctx.fillStyle = col; lastC = col; }
      for(let j = u > .25 && this.fallSlow < 3 ? 3 : 0; j >= 0; j--){ const uj = Math.max(0, u - j*.022), q = pull(uj), w = .8*uj*uj, c = Math.cos(w)*q, s = Math.sin(w)*q; ctx.globalAlpha = a*(j ? .42/j : 1); ctx.fillRect(cx + X*c - Y*s - zz/2, cy + X*s + Y*c - zz/2, zz, zz); }
      continue; }
    if(k === 6 && p.s > .0125 && p.kind !== 3){ const gs = sz*5.5; ctx.globalAlpha = Math.min(1, a*.45); ctx.drawImage(GLOW, sx - gs/2, sy - gs/2, gs, gs); }
    if(V < 1 && k === 8){ // a short wake along the path it came by, gone once it has settled
      const X = sx - cx, Y = sy - cy, go = 1 - V, n = 12, tz = sz*.42; if(col !== lastC){ ctx.fillStyle = col; lastC = col; }
      for(let j = n; j > 0; j--){ const q = 1 - j*go*.035, w = -j*go*.03, c = Math.cos(w)*q, s = Math.sin(w)*q; ctx.globalAlpha = Math.min(1, a)*.45*(1 - j/(n + 1))*Math.min(1, go*3); ctx.fillRect(cx + X*c - Y*s - tz/2, cy + X*s + Y*c - tz/2, tz, tz); } }
    if(k === 8){ const gr = sz*2.6; a *= Math.max(0, Math.min(1, (Math.min(sx, sy, W - sx, H - sy) - gr)/(gr*2)));   // fades out before the canvas edge instead of being cut by it
      const hg = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr); hg.addColorStop(0, `rgba(230,247,255,${(.9*Math.min(1, a)).toFixed(3)})`); hg.addColorStop(.25, `rgba(160,220,255,${(.35*Math.min(1, a)).toFixed(3)})`); hg.addColorStop(1, "rgba(160,220,255,0)");
      ctx.globalAlpha = 1; ctx.fillStyle = hg; ctx.fillRect(sx - gr, sy - gr, gr*2, gr*2); lastC = ""; continue; }
    ctx.globalAlpha = a > 1 ? 1 : a; if(col !== lastC){ ctx.fillStyle = col; lastC = col; } ctx.fillRect(sx - sz/2, sy - sz/2, sz, sz);
  }
  if(pick) JUMP.hand(pick, cv.getBoundingClientRect().width/W);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  if(hero){ GALAXY.draw(dt, bo, ph, red); return; }
  g = ctx.createRadialGradient(cx, cy, Rg*.72, cx, cy, Rg); g.addColorStop(0,"rgba(200,230,255,0)"); g.addColorStop(.85,`rgba(170,215,255,${(.16*ph).toFixed(3)})`); g.addColorStop(1,`rgba(230,245,255,${(.4*ph).toFixed(3)})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Rg, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(220,240,255,${(.45*ph).toFixed(3)})`; ctx.lineWidth = 1.1*dpr; ctx.beginPath(); ctx.arc(cx, cy, Rg, -Math.PI/2, -Math.PI/2 + TAU*ph); ctx.stroke();
  ctx.save(); ctx.translate(cx - Rg*.4, cy - Rg*.46); ctx.rotate(-.62); ctx.scale(1, .42);
  g = ctx.createRadialGradient(0,0,0,0,0,Rg*.42); g.addColorStop(0,`rgba(255,255,255,${(.38*ph).toFixed(3)})`); g.addColorStop(1,"rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, Rg*.42, 0, TAU); ctx.fill(); ctx.restore();
  ctx.globalCompositeOperation = "lighter"; ctx.save(); ctx.translate(cx, cy + R*1.2); ctx.scale(1, .28); g = ctx.createRadialGradient(0,0,0,0,0,R*.9);
  g.addColorStop(0,`rgba(95,214,230,${(.28*ph).toFixed(3)})`); g.addColorStop(1,"rgba(95,214,230,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R*.9, 0, TAU); ctx.fill(); ctx.restore();
  ctx.globalCompositeOperation = "source-over";
}
if(!ORB_CLASSIC){ const _f = ORB.frame; ORB.frame = function(now){ const cv = $("orb"); { const b = document.body.classList; if(b.contains("ffuhyper") || b.contains("ffupre")) ORB2_NEB.warm(105); }
  if(!cv || !cv.closest(".hero1,.hh3")) return _f.call(this, now);
  this.P6 ||= orb6Build(window.innerWidth < 500 ? 385 : 500); return orb6Frame.call(this, now); }; }
