import * as THREE from 'three';
import type { World } from '../world/World';
import type { TerrainRenderer } from './terrain';
import { U } from './shared';
import { waterNormal } from './textures';
/** Lakes, rivers, streams and puddles share one depth-aware, reflective water material. */
export class Water {
  group = new THREE.Group();
  constructor(world: World, t: TerrainRenderer) {
    const mk = (muddy: number, flow: boolean, scale: number) => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0, transparent: true, envMapIntensity: 1.35, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -1 });
      m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uH: t.uni.uH, uMap: t.uni.uMap, uTime: U.uTime, uWN: { value: waterNormal() }, uWind: U.uWind, uRain: U.uRainOn });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec2 vF;').replace('#include <fog_vertex>', `#include <fog_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz; vF=${flow ? 'uv' : 'vec2(0.)'};`).replace('#include <common>', flow ? '#include <common>' : '#include <common>');
        if (flow && !s.vertexShader.includes('attribute vec2 uv;')) s.vertexShader = s.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uH,uWN; uniform vec4 uMap; uniform float uTime,uRain; uniform vec2 uWind; varying vec3 vWP; varying vec2 vF; float gDepth;`)
          .replace('#include <color_fragment>', `float hg=texture2D(uH,((vWP.xz-uMap.x)/uMap.z+.5)/uMap.w).r; gDepth=max(0.,vWP.y-hg); vec3 deep=${muddy > 0.5 ? 'vec3(.055,.04,.025)' : 'vec3(.012,.045,.05)'}, sh=${muddy > 0.5 ? 'vec3(.13,.095,.06)' : 'vec3(.07,.12,.09)'}; diffuseColor.rgb=mix(sh,deep,1.-exp(-gDepth*${muddy > 0.5 ? '4.' : '.9'})); diffuseColor.a=clamp(1.-exp(-gDepth*${muddy > 0.5 ? '9.' : '2.6'}),0.,.97);
            float fm=smoothstep(.26,.02,gDepth)*texture2D(uWN,vWP.xz*.21+uTime*.03).r*smoothstep(.0,.03,gDepth); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.66,.66),fm*${muddy > 0.5 ? '.12' : '.75'}); diffuseColor.a=max(diffuseColor.a,fm*.7);`)
          .replace('#include <normal_fragment_maps>', `vec2 fl=${flow ? 'vec2(0.,-uTime*.55)' : 'uWind*uTime*.06'}; vec2 bp=${flow ? 'vec2(vF.x*1.2,vF.y*.35)' : `vWP.xz*${scale.toFixed(3)}`}; vec3 n1=texture2D(uWN,bp+fl).xyz*2.-1., n2=texture2D(uWN,bp.yx*2.3-fl*1.4+.3).xyz*2.-1., n3=texture2D(uWN,bp*.17+fl*.2).xyz*2.-1.; float ds=length(vViewPosition); vec2 nx=(n1.xy*.5+n2.xy*.35+n3.xy*.5)*${muddy > 0.5 ? '.12' : '.3'}*(1.+length(uWind)*.35)*mix(1.,.35,smoothstep(40.,500.,ds)); if(uRain>.05){ vec3 rn=texture2D(uWN,vWP.xz*1.9+vec2(fract(uTime*7.31),fract(uTime*5.7))).xyz*2.-1.; nx+=rn.xy*.35*uRain*smoothstep(60.,5.,ds); } normal=normalize((viewMatrix*vec4(nx.x,1.,nx.y,0.)).xyz);`); };
      m.customProgramCacheKey = () => `water${muddy}${flow}${scale}`; return m; };
    if (world.seaLevel > -100) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mk(0, false, 0.055)); p.scale.set(world.terrain.size * (world.id === 'nyc' ? 2.2 : 1), 1, world.terrain.size * (world.id === 'nyc' ? 2.2 : 1)); p.position.y = world.seaLevel; p.receiveShadow = true; this.group.add(p); }
    const mud = mk(1, false, 0.32), st = mk(0, true, 1); const disc = new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2);
    for (const w of world.water) { if (w.kind === 'disc') { const d = new THREE.Mesh(disc, mud); d.position.set(w.x, w.y, w.z); d.scale.setScalar(w.r); d.receiveShadow = true; this.group.add(d); } else if (w.kind === 'ribbon' && w.path && w.ys) { const P: number[] = [], V: number[] = [], I: number[] = [], h = w.half!; w.path.pts.forEach((p, i) => { const tn = w.path!.tan[i]; for (const s of [-1, 1]) { P.push(p.x + s * tn.z * h, w.ys![i], p.z - s * tn.x * h); V.push(s * 0.5 + 0.5, i * w.path!.step); } if (i) { const k = i * 2; I.push(k - 2, k, k - 1, k - 1, k, k + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); g.setIndex(I); g.computeVertexNormals(); const mm = new THREE.Mesh(g, st); (mm.material as THREE.Material).side = THREE.DoubleSide; this.group.add(mm); } }
  }
  dispose() { this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
}
