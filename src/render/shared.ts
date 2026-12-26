import * as THREE from 'three';
import { POOL_N, POOL_SIZE, poolTile } from '../world/World';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export interface QualitySpec { pixelRatio: number; msaa: number; shadow: number; shadowRange: number; grass: number; grassRange: number; treeNear: number; treeFar: number; ao: boolean; bloom: boolean; blur: boolean; particles: number; lod: number; rain: number; env: number; peds: number; cars: number; view: number; }
export const QUALITY: Record<Quality, QualitySpec> = {
  low: { pixelRatio: 0.75, msaa: 0, shadow: 1024, shadowRange: 45, grass: 0, grassRange: 0, treeNear: 45, treeFar: 700, ao: false, bloom: false, blur: false, particles: 500, lod: 0.6, rain: 1500, env: 64, peds: 12, cars: 14, view: 1800 },
  medium: { pixelRatio: 1, msaa: 2, shadow: 2048, shadowRange: 60, grass: 14000, grassRange: 32, treeNear: 75, treeFar: 1100, ao: false, bloom: true, blur: true, particles: 1000, lod: 0.85, rain: 4000, env: 128, peds: 30, cars: 26, view: 3200 },
  high: { pixelRatio: 1.25, msaa: 4, shadow: 3072, shadowRange: 75, grass: 42000, grassRange: 48, treeNear: 110, treeFar: 1700, ao: false, bloom: true, blur: true, particles: 1800, lod: 1.1, rain: 8000, env: 256, peds: 55, cars: 40, view: 6000 },
  ultra: { pixelRatio: 2, msaa: 4, shadow: 4096, shadowRange: 95, grass: 95000, grassRange: 62, treeNear: 160, treeFar: 3000, ao: true, bloom: true, blur: true, particles: 2800, lod: 1.6, rain: 14000, env: 256, peds: 80, cars: 60, view: 9000 },
};
/** Uniforms shared by every patched material. */
export const U = {
  uTime: { value: 0 }, uWet: { value: 0 }, /** Puddle fill 0..1, the same number the tyres read. */ uPool: { value: 0 }, uPoolT: { get value() { return poolTexture(); } }, uSnow: { value: 0 }, uWind: { value: new THREE.Vector2(1, 0) }, uNight: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uRainOn: { value: 0 }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSkyCol: { value: new THREE.Color(0.5, 0.6, 0.8) }, uFogCol: { value: new THREE.Color(0.6, 0.7, 0.8) },
};
export const NOISE_GLSL = /* glsl */ `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm2(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.25+vn(p*4.1+3.)*.125+vn(p*8.3+1.)*.0625;}
`;
let poolT: THREE.DataTexture | null = null;
function poolTexture() { if (!poolT) { poolT = new THREE.DataTexture(poolTile as Float32Array<ArrayBuffer>, POOL_N, POOL_N, THREE.RedFormat, THREE.FloatType); poolT.wrapS = poolT.wrapT = THREE.RepeatWrapping; poolT.minFilter = poolT.magFilter = THREE.LinearFilter; poolT.needsUpdate = true; } return poolT; }
/** Standing water: depth read from the same tile as the physics, shoreline darkening, and rings where drops land. */
export const POOL_GLSL = /* glsl */ `uniform sampler2D uPoolT; uniform float uPool,uRainOn,uTime;
float poolD(vec2 p){ return uPool<.02?-1.:uPool*.2-texture2D(uPoolT,p/${POOL_SIZE.toFixed(1)}).r; }
vec2 ripple(vec2 p){ vec2 o=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(k==0?3.1:4.7)+float(k)*17.3, id=floor(q); float r=h21(id+float(k)*5.), t=fract(uTime*(.9+r*.5)+r*7.), n=h21(id+floor(uTime*(.9+r*.5)+r*7.)); vec2 c=fract(q)-.5-(vec2(n,fract(n*37.))-.5)*.5; float d=length(c), w=sin((d-t*.45)*46.)*smoothstep(.09,.0,abs(d-t*.45))*(1.-t)*step(1.-uRainOn*1.3,h21(id*1.7+floor(uTime*.9))); o+=c/max(d,.01)*w; } return o; }
`;
/** Snow cover and rain wetness for any standard material that sits outdoors. */
export function weatherize<T extends THREE.Material>(m: T, o: { snow?: number; wet?: number; puddles?: boolean } = {}): T {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); s.uniforms.uWet = U.uWet; s.uniforms.uSnow = U.uSnow; if (o.puddles) Object.assign(s.uniforms, { uPool: U.uPool, uPoolT: U.uPoolT, uRainOn: U.uRainOn, uTime: U.uTime }); if (s.fragmentShader.includes('vWPos')) return;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNor;').replace('#include <fog_vertex>', `#include <fog_vertex>\n vec4 wpq=vec4(transformed,1.); vec3 wnq=objectNormal;\n#ifdef USE_INSTANCING\n wpq=instanceMatrix*wpq; wnq=mat3(instanceMatrix)*wnq;\n#endif\n vWPos=(modelMatrix*wpq).xyz; vWNor=normalize(mat3(modelMatrix)*wnq);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos; varying vec3 vWNor; uniform float uWet,uSnow;\n${NOISE_GLSL}${o.puddles ? POOL_GLSL : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { float up=smoothstep(.45,.85,vWNor.y); float n=fbm2(vWPos.xz*.7);
        float w=uWet*${(o.wet ?? 1).toFixed(2)}*mix(.55,1.,up); diffuseColor.rgb*=1.-.38*w; roughnessFactor=mix(roughnessFactor,.22,w*.75);
        ${o.puddles ? 'float pdD=poolD(vWPos.xz), pd=smoothstep(0.,.02,pdD)*step(.985,vWNor.y); diffuseColor.rgb*=1.-.3*smoothstep(-.05,0.,pdD)*up*step(.02,uPool); roughnessFactor=mix(roughnessFactor,.03,pd); diffuseColor.rgb*=1.-(.35+.4*smoothstep(0.,.15,pdD))*pd;' : ''}
        float sn=smoothstep(.35,.75,uSnow*1.5*up+n*.35-.2)*${(o.snow ?? 1).toFixed(2)}*step(.02,uSnow); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.89,.94),sn); roughnessFactor=mix(roughnessFactor,.85,sn); }`)
      .replace('#include <normal_fragment_maps>', o.puddles ? '#include <normal_fragment_maps>\n if(uRainOn>.03&&vWNor.y>.985&&length(vViewPosition)<26.){ float pk=smoothstep(0.,.02,poolD(vWPos.xz)); if(pk>.01){ vec2 rp2=ripple(vWPos.xz)*.35*pk; normal=normalize(normal+(viewMatrix*vec4(rp2.x,0.,rp2.y,0.)).xyz); } }' : '#include <normal_fragment_maps>');
  };
  const k = `w${o.snow ?? 1}${o.wet ?? 1}${o.puddles ? 1 : 0}`, pk = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => k + (pk ? pk() : '') + (prev ? prev.toString().length : ''); return m;
}
export const hex = (c: string) => new THREE.Color(c);
