// ポスト処理: HDR → ブルーム(ダウン/アップサンプル連鎖) → 合成(トーンマップ・色収差・周辺減光・粒状)
import { T } from './patch.js';
const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = () => new T.Mesh(new T.PlaneGeometry(2, 2));
export class Post {
  constructor(r) {
    this.r = r; this.scene = new T.Scene(); this.cam = new T.Camera(); this.q = quad(); this.q.frustumCulled = false; this.scene.add(this.q); 
    const mk = (u, fs) => new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: '#define KB\n' + fs, depthTest: false, depthWrite: false });
    this.down = mk({ t: { value: null }, px: { value: new T.Vector2() }, th: { value: 0 } }, `varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float th;
      vec3 s(vec2 o){ return min(texture2D(t, v + o*px).rgb, vec3(24.)); }
      void main(){ vec3 a = s(vec2(0.))*4.; a += s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)); a += (s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,2))+s(vec2(0,-2)))*.5; a /= 10.;
      if (th > 0.) { float l = max(a.r, max(a.g, a.b)); float k = clamp(l - th + .35, 0., .7); k = k*k/1.4; a *= max(k, l - th)/max(l, 1e-4); } gl_FragColor = vec4(a, 1.); }`);
    this.up = mk({ t: { value: null }, b: { value: null }, px: { value: new T.Vector2() }, k: { value: 0.75 } }, `varying vec2 v; uniform sampler2D t, b; uniform vec2 px; uniform float k;
      void main(){ vec3 a = texture2D(t, v).rgb*4.; vec2 o = px; a += (texture2D(t,v+vec2(o.x,0)).rgb+texture2D(t,v-vec2(o.x,0)).rgb+texture2D(t,v+vec2(0,o.y)).rgb+texture2D(t,v-vec2(0,o.y)).rgb)*2.; a += texture2D(t,v+o).rgb+texture2D(t,v-o).rgb+texture2D(t,v+vec2(o.x,-o.y)).rgb+texture2D(t,v+vec2(-o.x,o.y)).rgb; gl_FragColor = vec4(texture2D(b, v).rgb + a/16.*k, 1.); }`);
    this.u = { t: { value: null }, b: { value: null }, bloom: { value: 0.6 }, wide: { value: 1 }, expo: { value: 1 }, ca: { value: 0 }, vig: { value: 0.3 }, flash: { value: new T.Color(0, 0, 0) }, fade: { value: 0 }, fadeC: { value: new T.Color(0, 0, 0) }, sat: { value: 1 }, con: { value: 1 }, lift: { value: new T.Color(0, 0, 0) }, gain: { value: new T.Color(1, 1, 1) }, time: { value: 0 }, asp: { value: 1 }, grain: { value: 0.02 }, soft: { value: 1 }, wipe: { value: 0 }, dark: { value: 0 }, blind: { value: 0 }, swap: { value: 0 }, flip: { value: 0 }, spot: { value: new T.Vector3() }, hue: { value: new T.Matrix3() } };
    this.out = mk(this.u, `varying vec2 v; uniform sampler2D t, b; uniform float wide, bloom, expo, ca, vig, fade, sat, con, time, asp, grain, wipe, dark, soft, blind, swap, flip; uniform vec3 flash, fadeC, lift, gain, spot; uniform mat3 hue;
      vec3 neutral(vec3 c){ float sc=.8-.04, ds=.15; float x=min(c.r,min(c.g,c.b)); float o = x<.08 ? x-6.25*x*x : .04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<sc) return c; float d=1.-sc; float np=1.-d*d/(p+d-sc); c*=np/p; float g=1.-1./(ds*(p-np)+1.); return mix(c, vec3(np), g); }
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){ vec2 c = v-.5, w0 = v; if (v.y > 1.-flip) w0.y = 1.-v.y; /* 天井: 回さずに、線が通った所から上下を入れ替える */ float r2 = dot(c*vec2(min(asp,1.6),1.), c*vec2(min(asp,1.6),1.)); vec2 o = c*r2*ca; vec3 a;
        if (ca > .001) a = vec3(texture2D(t, w0+o).r, texture2D(t, w0).g, texture2D(t, w0-o).b); else a = texture2D(t, w0).rgb;
        a = a + texture2D(b, w0).rgb*bloom*wide; a *= expo; if (soft < .999) { float p = max(a.r, max(a.g, a.b)); if (p > .62) a *= (.62 + (p-.62)*soft)/p; } a = max(hue*a, 0.); a = a*gain + lift*(1.-clamp(a,0.,1.)); a *= 1. - vig*smoothstep(.12, .75, r2); a += flash; if (dark > .001) { vec2 q = (v-vec2(.5,.36))*vec2(asp,1.)*vec2(.9,1.25); a *= mix(1., smoothstep(.36,.1,length(q))*.97+.03, dark); }
        if (swap > .001) a = mix(a, vec3(1.,.12,.62)*.75, swap*.42*smoothstep(.17,.55,r2));
        if (blind > .001) a *= mix(1., 1.-smoothstep(spot.z*.55, spot.z, length((w0-spot.xy)*vec2(asp,1.))), blind);
        if (flip > .001 && flip < .999) a += vec3(.75,.95,1.)*smoothstep(.012, .0, abs(v.y-1.+flip)); a = neutral(max(a, 0.)); float l = dot(a, vec3(.2126,.7152,.0722)); a = mix(vec3(l), a, sat); a = clamp((a-.5)*con+.5, 0., 1.);
        a = mix(a*12.92, 1.055*pow(max(a,1e-5), vec3(1./2.4))-.055, step(.0031308, a));
        a += (h(v*917.+fract(time)*31.)-.5)*grain; float w = fade; if (wipe > 0.) w = smoothstep(-.12, .0, wipe*1.35 - length(c*vec2(asp,1.))/ (.5*length(vec2(asp,1.)))*1.2 ); a = mix(a, fadeC, clamp(w,0.,1.)); gl_FragColor = vec4(a, 1.); }`);
  }
  // 明るさの幅を保ったまま、1画素の容量を半分にできる形式が使えるか
  packed() {
    if (this.pk !== undefined) return this.pk; const gl = this.r.getContext(); this.pk = false; if (!gl.getExtension('EXT_color_buffer_float')) return false; const f = gl.createFramebuffer(), b = gl.createRenderbuffer(), old = gl.getParameter(gl.FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindRenderbuffer(gl.RENDERBUFFER, b);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(2, gl.getParameter(gl.MAX_SAMPLES)), gl.R11F_G11F_B10F, 8, 8); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, b); this.pk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && !gl.getError(); gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, old); gl.deleteRenderbuffer(b); gl.deleteFramebuffer(f); return this.pk;
  }
  // fine: にじみを半分の大きさから作る。そうでなければ4分の1から(見た目はほぼ同じで、画素の処理が約4分の1)
  size(w, h, samples, fine) {
    this.dispose(); this.fine = fine; this.levels = fine ? 5 : 4; const o = { ...(this.packed() && !fine ? { type: T.UnsignedInt101111Type, format: T.RGBFormat } : { type: T.HalfFloatType }), minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false };
    this.main = new T.WebGLRenderTarget(w, h, { ...o, samples, depthBuffer: true }); this.d = []; this.p = []; let a = fine ? w : w >> 1, b = fine ? h : h >> 1;
    for (let i = 0; i < this.levels; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.d.push(new T.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); if (i < this.levels - 1) this.p.push(new T.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); } this.u.asp.value = w / h;
  }
  dispose() { this.main?.dispose(); this.d?.forEach(x => x.dispose()); this.p?.forEach(x => x.dispose()); }
  pass(m, target) { this.q.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, cam, threshold) {
    const r = this.r; r.setRenderTarget(this.main); r.clear(); r.render(scene, cam); let src = this.main;
    for (let i = 0; i < this.levels; i++) { this.down.uniforms.t.value = src.texture; { const k = i || this.fine ? 1 : 2; this.down.uniforms.px.value.set(k / src.width, k / src.height); } this.down.uniforms.th.value = i ? 0 : threshold; this.pass(this.down, this.d[i]); src = this.d[i]; }
    for (let i = this.levels - 2; i >= 0; i--) { this.up.uniforms.t.value = src.texture; this.up.uniforms.b.value = this.d[i].texture; this.up.uniforms.px.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.p[i]); src = this.p[i]; }
    this.u.t.value = this.main.texture; this.u.b.value = src.texture; this.u.wide.value = this.fine ? 1 : 1.12; this.pass(this.out, null);
  }
}
