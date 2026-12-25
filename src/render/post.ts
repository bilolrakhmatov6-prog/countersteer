import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { QualitySpec } from './shared';

/** HDR pipeline: MSAA scene, bloom, then a single pass for motion blur, lens rain, tone mapping and grading. */
export class Post {
  composer: EffectComposer; private rp: RenderPass; private bloom: UnrealBloomPass | null = null; final: ShaderPass; drops = 0; private seed = 0;
  constructor(private r: THREE.WebGLRenderer, public q: QualitySpec, scene: THREE.Scene, cam: THREE.Camera) {
    const s = r.getDrawingBufferSize(new THREE.Vector2()), t = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: q.msaa }); this.composer = new EffectComposer(r, t); this.composer.setPixelRatio(1); this.composer.setSize(s.x, s.y); this.rp = new RenderPass(scene, cam); this.composer.addPass(this.rp); if (q.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), 0.22, 0.55, 1.6); this.composer.addPass(this.bloom); }
    this.final = new ShaderPass(new THREE.ShaderMaterial({ defines: { BLUR: q.blur ? 1 : 0 }, uniforms: { tDiffuse: { value: null }, uBlur: { value: 0 }, uPan: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2(0.5, 0.52) }, uExp: { value: 1 }, uDrop: { value: 0 }, uT: { value: 0 }, uAsp: { value: 1 }, uFade: { value: 1 }, uHurt: { value: 0 }, uSat: { value: 1.06 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uBlur,uExp,uDrop,uT,uAsp,uFade,uHurt,uSat; uniform vec2 uPan,uC; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 aces(vec3 x){ const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=A*(x/.6); x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(B*x,0.,1.); }
vec2 lens(vec2 uv){ vec2 o=vec2(0.); for(int k=0;k<2;k++){ float s=k==0?9.:16.; vec2 g=vec2(uv.x*uAsp,uv.y)*s; float col=floor(g.x); g.y+=uT*(.25+.5*h(vec2(col,float(k))))*step(.55,h(vec2(col,3.)))+h(vec2(col,1.))*9.; vec2 i=floor(g),f=fract(g)-.5; float r=h(i+float(k)*7.), life=fract(uT*.22+r*9.); if(r<uDrop*.42){ vec2 p=f-(vec2(h(i+2.),h(i+5.))-.5)*.5; float d=length(p*vec2(1.,.8)); float R=.08+.17*h(i+9.); o+=p*smoothstep(R,R*.3,d)*(1.-life)*.42; } } return o; }
void main(){ vec2 uv=vUv; if(uDrop>.01) uv-=lens(uv)*.32; vec3 c;
#if BLUR
 vec2 d=uv-uC; float r=length(d*vec2(uAsp,1.)); float rider=smoothstep(.12,.34,length((uv-vec2(.5,.36))*vec2(uAsp*1.15,.8))); vec2 v=(d*uBlur*smoothstep(.12,.75,r)+uPan)*rider; float n=h(vUv*917.+uT)-.5; c=vec3(0.); if(dot(v,v)>1e-7){ for(int i=0;i<9;i++){ float k=(float(i)+n)/8.-.5; c+=min(texture2D(tDiffuse,uv-v*k).rgb,vec3(24.)); } c/=9.; } else c=texture2D(tDiffuse,uv).rgb;
#else
 c=texture2D(tDiffuse,uv).rgb;
#endif
 c*=uExp; vec2 q=vUv-.5; c*=1.-dot(q,q)*.55; c=aces(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat*(1.-uHurt*.7)); c=mix(c,c*vec3(1.02,1.,.965)+vec3(0.,.002,.008),.8); c=mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); c+=(h(vUv*713.+uT)-.5)/170.; gl_FragColor=vec4(c*uFade,1.); }` })); this.composer.addPass(this.final); void this.seed;
  }
  set(scene: THREE.Scene, cam: THREE.Camera) { this.rp.scene = scene; this.rp.camera = cam; }
  resize() { const s = this.r.getDrawingBufferSize(new THREE.Vector2()); this.composer.setSize(s.x, s.y); }
  render(dt: number) { const u = this.final.uniforms, s = this.r.getDrawingBufferSize(new THREE.Vector2()); u.uAsp.value = s.x / s.y; u.uT.value = (u.uT.value + dt) % 1000; u.uDrop.value = this.drops; this.composer.render(dt); }
  set glow(v: number) { if (this.bloom) { this.bloom.enabled = v > 0; this.bloom.strength = v; } }
  dispose() { this.bloom?.dispose(); this.final.dispose(); this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.composer.dispose(); }
}
