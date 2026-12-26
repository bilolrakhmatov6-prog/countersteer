import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Condition } from '../sim/condition';
import type { Wheel } from '../sim/Motorcycle';
import { U } from './shared';

/**
 * Weathering for the bike and the rider's kit. Every vertex carries which zones it belongs to (zw), where it sat when the
 * model was built (rp, so patterns stay glued to the part) and how directly tyre spray or rain reaches it (rp.w).
 * The Condition numbers then decide coverage; the masks and noise decide where it lands first.
 */
export interface Weather { uMudZ: { value: THREE.Vector4 }; uDustZ: { value: THREE.Vector4 }; uWetZ: { value: THREE.Vector4 }; uScr: { value: THREE.Vector4 }; uTone: { value: THREE.Color }; uMisc: { value: THREE.Vector4 }; uTime: { value: number }; uDrops: { value: number }; }
/** Shared by every bike and rider so that one setting reaches them all. */
export const DROPS = { value: 1 };
export const weather = (): Weather => ({ uMudZ: { value: new THREE.Vector4(0, 0, 0, 0) }, uDustZ: { value: new THREE.Vector4(0, 0, 0, 0) }, uWetZ: { value: new THREE.Vector4(0, 0, 0, 0) }, uScr: { value: new THREE.Vector4(0, 0, 0, 0) }, uTone: { value: new THREE.Color(0.11, 0.066, 0.036) }, uMisc: { value: new THREE.Vector4(0, 0, 0, 0) }, uTime: U.uTime, uDrops: DROPS });
const v4 = (o: THREE.Vector4, a: number[]) => o.set(a[0], a[1], a[2], a[3]);
export function showBike(w: Weather, c: Condition) { v4(w.uMudZ.value, c.mud); v4(w.uDustZ.value, c.dust); v4(w.uWetZ.value, c.wet); v4(w.uScr.value, c.scr); w.uTone.value.setRGB(c.tone[0], c.tone[1], c.tone[2]); w.uMisc.value.set(c.fresh, c.soot, c.panel, 0); }
export function showRider(w: Weather, c: Condition) { v4(w.uMudZ.value, c.rMud); v4(w.uDustZ.value, c.rDust); v4(w.uWetZ.value, c.rWet); w.uTone.value.setRGB(c.tone[0], c.tone[1], c.tone[2]); w.uMisc.value.set(c.fresh, 0, 0, 0); }

/** What the surface is made of, for how it takes water: metal and paint bead, rubber darkens a little, cloth soaks. */
export type Kind = 'hard' | 'paint' | 'pipe' | 'rubber' | 'cloth' | 'leather';
const NOISE3 = `float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float gh1(float n){return fract(sin(n*91.345)*47453.5453);}
vec2 gh2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}`;
const BODY = `
{ vec3 gp=vRp.xyz; float ex=vRp.w, big=vn3(gp*8.), mid=vn3(gp*21.+3.1), fine=vn3(gp*74.); float t=clamp(((big*.42+mid*.36+fine*.22)-.24)*1.95,0.,1.);
  float mA=clamp(dot(vZw,uMudZ),0.,1.), dA=clamp(dot(vZw,uDustZ),0.,1.), wA=clamp(dot(vZw,uWetZ),0.,1.), fresh=uMisc.x, up=vRn.y;
  // --- wear first: it is in the surface, under everything else
#ifdef G_SCRATCH
  { float side=vRn.x>0.?uScr.x:uScr.y, out1=smoothstep(.45,.85,abs(vRn.x)); float s=side*out1+uScr.z*smoothstep(.35,.8,vRn.z)+uScr.w*smoothstep(.4,.9,-up)*step(gp.y,.45);
    if(s>.01){ float a=.35+vn3(gp*3.)*.5; vec2 q=vec2(gp.z*cos(a)+gp.y*sin(a),gp.y*cos(a)-gp.z*sin(a)); float l1=vn3(vec3(q.x*5.,q.y*260.,gp.x*9.)), l2=vn3(vec3(q.x*9.+7.,q.y*620.,3.)); float patchy=smoothstep(.62-.5*s,.9-.5*s,vn3(gp*6.5)); float sc=smoothstep(.8-.25*s,.9-.2*s,l1*.6+l2*.4)*patchy*min(1.,s*2.2);
      sc=max(sc,smoothstep(.74,.8,vn3(gp*17.)*.6+l1*.4)*patchy*smoothstep(.3,.8,s)); diffuseColor.rgb=mix(diffuseColor.rgb,G_UNDER,sc*.85); roughnessFactor=mix(roughnessFactor,.62,sc); gCoat*=1.-sc; } }
#endif
#ifdef G_PAINT
  if(uMisc.z>.02){ float e=abs(vn3(gp*vec3(13.,15.,12.))-.5)*2.+(vn3(gp*70.)-.5)*.09; float cr=(1.-smoothstep(.012,.05,e))*smoothstep(1.-uMisc.z*.75,1.05-uMisc.z*.6,vn3(gp*4.+9.)+.12); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03),cr*.9); roughnessFactor=mix(roughnessFactor,.8,cr); gCoat*=1.-cr; }
#endif
#ifdef G_PIPE
  { float s=uMisc.y*(.35+.65*big); diffuseColor.rgb*=1.-.75*s; roughnessFactor=mix(roughnessFactor,.75,s); metalnessFactor*=1.-.5*s; }
#endif
  // --- water
  float soak=wA;
#ifdef G_POROUS
  { // damp patches start where water lands and spread until the cloth is soaked through
    float th=1.-(ex*.55+t*.45); soak=smoothstep(th-.18,th+.12,wA*1.35-.08)*smoothstep(0.,.06,wA); soak=mix(soak,1.,smoothstep(.8,1.,wA)); float k=soak*(.35+.65*wA);
    diffuseColor.rgb*=mix(1.,G_DARK,k); diffuseColor.rgb=pow(diffuseColor.rgb,vec3(1.+.12*k)); roughnessFactor=mix(roughnessFactor,.36,k*G_SHINE); }
#else
  diffuseColor.rgb*=1.-.18*wA; roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.3),wA*.75);
#endif
  float gpx=length(fwidth(gp)), bf=1.-smoothstep(.22,.6,gpx*G_DROP); // detail finer than a pixel only shimmers, so it is faded out
  if(uDrops>.5&&wA>.03&&bf>.01){ // beads that sit, and beads that run down
    vec3 an=abs(vRn); vec2 q=an.x>max(an.y,an.z)?gp.zy:an.y>an.z?gp.xz:gp.xy; float horiz=step(max(an.x,an.z),an.y); float amt=wA*(1.-.75*G_POR);
    vec2 g=q*G_DROP, id=floor(g), r=gh2(id), c=fract(g)-.5-(r-.5)*.55; float rad=(.13+.24*r.x)*smoothstep(1.-amt,1.12-amt,r.y); float d=length(c)/max(rad,.001), bead=rad>.02?1.-smoothstep(.72,1.,d):0.; vec2 bn=c/max(rad,.001)*bead;
    if(horiz<.5){ float col=floor(q.x*70.), hr=gh1(col); float yy=q.y*9.+uTime*(.35+.9*hr)*(.4+wA)+hr*17., cell=floor(yy), fy=fract(yy), on=step(1.-amt*.5,gh1(col*3.7+cell*1.3)); float wob=(vn3(vec3(q.y*30.,col,1.))-.5)*.5, dx=fract(q.x*70.)-.5-wob; float hd=on*(1.-smoothstep(.55,1.,length(vec2(dx/.3,(fy-.16)/.09)))), tr=on*(1.-smoothstep(.1,.22,abs(dx)))*step(.16,fy)*(1.-fy); bead=max(bead,hd); bn+=vec2(dx/.3,(fy-.16)/.09)*hd; roughnessFactor=mix(roughnessFactor,.08,tr*.8); diffuseColor.rgb*=1.-.12*tr; }
    bead*=bf; if(bead>.01){ vec3 dq1=dFdx(vViewPosition), dq2=dFdy(vViewPosition); vec2 s1=dFdx(q), s2=dFdy(q); vec3 T1=normalize(dq1*s2.y-dq2*s1.y+1e-9), B1=normalize(-dq1*s2.x+dq2*s1.x+1e-9); normal=normalize(normal-(T1*bn.x+B1*bn.y)*.55*bead); roughnessFactor=mix(roughnessFactor,.04,bead); metalnessFactor*=1.-.4*bead; diffuseColor.rgb*=1.-.15*bead; } }
  // --- dust: a film, thickest where it can settle
  { float d=clamp(dA*(.55+.55*max(0.,up)+.35*ex)*(.62+.55*t),0.,1.)*(1.-.85*wA); diffuseColor.rgb=mix(diffuseColor.rgb,uTone*2.5+.012,d*.82); roughnessFactor=mix(roughnessFactor,.93,d); metalnessFactor*=1.-.85*d; gCoat*=1.-d; }
  // --- mud: specks first, then clots that join up into a crust
  if(mA>.004){ float m=mA*mix(.42,1.22,ex); float mv=m-(1.-t), aw=max(.07,fwidth(mv)*1.1), f=smoothstep(-aw,aw,mv-.02), sv=m*.55-(1.-vn3(gp*G_SPECK))*.62, sw=max(.03,fwidth(sv)*1.1), sp=smoothstep(-sw,sw,sv-.025)*step(.03,m)*(1.-smoothstep(.004,.012,gpx)*.6), film=smoothstep(-.42,.05,mv)*smoothstep(.05,.3,m)*(.42+.25*fine); float k=max(max(f,sp),film); if(k>.003){
      float hgt=(mid*.55+fine*.45)*k; vec3 dq1=dFdx(-vViewPosition), dq2=dFdy(-vViewPosition); float h1=dFdx(hgt), h2=dFdy(hgt); vec3 R1=cross(dq2,normal), R2=cross(normal,dq1); float det=dot(dq1,R1); if(abs(det)>1e-12) normal=normalize(abs(det)*normal-sign(det)*(h1*R1+h2*R2)*(.012+.02*m)/(1.+gpx*gpx*90000.));
      float wetMud=clamp(max(fresh*.85,wA),0.,1.); vec3 mc=uTone*(.72+.6*fine)*mix(2.15,1.,wetMud); float crack=(1.-smoothstep(.0,.07,abs(vn3(gp*34.)-.5)))*(1.-wetMud)*smoothstep(.35,.8,f*m); mc*=1.-.45*crack;
      diffuseColor.rgb=mix(diffuseColor.rgb,mc,k*.97); roughnessFactor=mix(roughnessFactor,mix(.97,.34+.3*fine,wetMud*.8),k); metalnessFactor*=1.-k; gCoat*=1.-k; } }
}`;
const DEFORM_PARS = 'uniform vec4 uCn[2],uCq[2]; uniform vec2 uTy;';
/** Tyre carcass: anything that would be inside the ground or the obstacle is pushed back to its surface, and the sidewall bulges to make room. */
const DEFORM = `{ vec3 p0=transformed; float rr=length(p0.yz); float live=smoothstep(uTy.x-.004,uTy.x+.012,rr);
  for(int i=0;i<2;i++){ float pen=uCn[i].w; if(pen<.0004) continue; vec3 n=uCn[i].xyz, e=transformed-uCq[i].xyz; vec3 f=normalize(cross(vec3(1.,0.,0.),n)); float s=dot(e,f), d=-dot(e,n)-s*s*uCq[i].w*.5; float soft=.006; float push=d>soft?d:(d>-soft?(d+soft)*(d+soft)/(4.*soft):0.); transformed+=n*push*live;
    float len=sqrt(max(.0004,2.*uTy.y*pen))+.03; float near=exp(-s*s/(len*len))*smoothstep(uTy.y*.92,.0,abs(d+0.)); float side=smoothstep(uTy.x,mix(uTy.x,uTy.y,.45),rr)*(1.-smoothstep(mix(uTy.x,uTy.y,.6),uTy.y,rr)*.75); transformed.x+=sign(p0.x)*min(abs(p0.x)*.55,pen*.62)*near*side*live; } }`;
export interface TireU { uCn: { value: THREE.Vector4[] }; uCq: { value: THREE.Vector4[] }; uTy: { value: THREE.Vector2 }; }
export const tireU = (rim: number, R: number): TireU => ({ uCn: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }, uCq: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }, uTy: { value: new THREE.Vector2(rim, R) } });
const tq = new THREE.Quaternion(), t3 = new THREE.Vector3();
/** Hand the physics contact patches to the shader, in the spinning wheel's own frame. */
export function squash(u: TireU, w: Wheel, g: THREE.Object3D) {
  g.getWorldQuaternion(tq).invert(); for (let i = 0; i < 2; i++) { const c = w.con[i], n = u.uCn.value[i], q = u.uCq.value[i]; if (!w.contact || c.pen <= 0) { n.w = 0; continue; } t3.copy(c.n).applyQuaternion(tq); n.set(t3.x, t3.y, t3.z, c.pen); t3.copy(c.q).applyQuaternion(tq); q.set(t3.x, t3.y, t3.z, c.k); }
}

export function grime<T extends THREE.Material>(m: T, w: Weather, kind: Kind = 'hard', tire?: TireU): T {
  const d: string[] = []; if (kind === 'paint') d.push('G_PAINT', 'G_SCRATCH'); if (kind === 'hard') d.push('G_SCRATCH'); if (kind === 'pipe') d.push('G_PIPE', 'G_SCRATCH'); const por = kind === 'cloth' || kind === 'leather' || kind === 'rubber'; if (por) d.push('G_POROUS');
  const defs = d.map((x) => `#define ${x}`).join('\n') + `\n#define G_UNDER ${kind === 'paint' ? 'vec3(.42,.42,.4)' : 'vec3(.5,.5,.49)'}\n#define G_DARK ${kind === 'cloth' ? '.34' : kind === 'leather' ? '.62' : '.7'}\n#define G_SHINE ${kind === 'cloth' ? '.62' : kind === 'leather' ? '.9' : '.75'}\n#define G_POR ${kind === 'cloth' ? '1.' : por ? '.5' : '0.'}\n#define G_DROP ${kind === 'cloth' ? '150.' : '105.'}\n#define G_SPECK ${kind === 'cloth' ? '96.' : '120.'}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, w); if (tire) Object.assign(s.uniforms, tire);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 zw,rp; varying vec4 vZw,vRp; varying vec3 vRn;${tire ? DEFORM_PARS : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vZw=zw; vRp=rp; vRn=normal;${tire ? DEFORM : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${defs}\nuniform vec4 uMudZ,uDustZ,uWetZ,uScr,uMisc; uniform vec3 uTone; uniform float uTime,uDrops; varying vec4 vZw,vRp; varying vec3 vRn; float gCoat; ${NOISE3}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n gCoat=1.; ${BODY}`).replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat*=gCoat;\n#endif\n#ifdef USE_IRIDESCENCE\n material.iridescence*=gCoat;\n#endif');
  };
  m.customProgramCacheKey = () => `grime-${kind}${tire ? 't' : ''}`; return m;
}

type Weigh = (p: THREE.Vector3, n: THREE.Vector3, out: number[], o: THREE.Object3D) => number;
/** Write the zone masks into every weathered mesh below `root`, measured in the frame of `frame`. */
export function bakeZones(root: THREE.Object3D, frame: THREE.Object3D, weigh: Weigh) {
  root.updateMatrixWorld(true); frame.updateWorldMatrix(true, false); const inv = frame.matrixWorld.clone().invert(), M = new THREE.Matrix4(), NM = new THREE.Matrix3(), p = new THREE.Vector3(), n = new THREE.Vector3(), w = [0, 0, 0, 0];
  root.traverse((o) => { const me = o as THREE.Mesh; if (!me.isMesh || !me.geometry.attributes.position || !String((me.material as THREE.Material).customProgramCacheKey?.()).startsWith('grime')) return; let g = me.geometry; if (g.attributes.zw) { if (g.userData.zoned === me.uuid) return; g = me.geometry = g.clone(); }
    M.multiplyMatrices(inv, me.matrixWorld); NM.getNormalMatrix(M); const P = g.attributes.position, N = g.attributes.normal, c = P.count, z = new Uint8Array(c * 4), r = new Float32Array(c * 4);
    for (let i = 0; i < c; i++) { p.fromBufferAttribute(P, i).applyMatrix4(M); n.fromBufferAttribute(N, i).applyMatrix3(NM).normalize(); const e = weigh(p, n, w, me), s = w[0] + w[1] + w[2] + w[3] || 1; for (let k = 0; k < 4; k++) z[i * 4 + k] = 255 * w[k] / s; r[i * 4] = p.x; r[i * 4 + 1] = p.y; r[i * 4 + 2] = p.z; r[i * 4 + 3] = clamp(e); }
    g.setAttribute('zw', new THREE.BufferAttribute(z, 4, true)); g.setAttribute('rp', new THREE.BufferAttribute(r, 4)); g.userData.zoned = me.uuid; });
}
/** Exposure masks for a vehicle: how squarely each bit of surface faces the spray leaving either tyre. */
export function bikeZones(hz: number, rF: number, rR: number): Weigh {
  const fw = new THREE.Vector3(0, rF, hz), rw = new THREE.Vector3(0, rR, -hz), d = new THREE.Vector3();
  return (p, n, w) => {
    const dF = Math.hypot(p.y - fw.y, p.z - fw.z), dR = Math.hypot(p.y - rw.y, p.z - rw.z), low = clamp(1.25 - p.y / 0.62);
    w[0] = clamp(1.35 - dF / (rF * 1.35)) * 2; w[1] = clamp(1.35 - dR / (rR * 1.35)) * 2; w[2] = clamp(low * 1.3) * 0.9; w[3] = clamp((p.y - 0.42) / 0.3) * 0.8;
    d.copy(fw).sub(p).setX(0).normalize(); const eF = Math.max(0, n.dot(d)) * clamp(1.5 - dF / 0.9); d.copy(rw).sub(p).setX(0).normalize(); const eR = Math.max(0, n.dot(d)) * clamp(1.6 - dR / 0.8), under = Math.max(0, -n.y) * low, onWheel = dF < rF * 0.99 || dR < rR * 0.99 ? 0.55 : 0;
    return 0.16 + 0.3 * low + 0.7 * Math.max(eF, eR) + 0.3 * under + onWheel * 0.5;
  };
}
