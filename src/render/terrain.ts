import * as THREE from 'three';
import type { World } from '../world/World';
import { NOISE_GLSL, POOL_GLSL, U, type QualitySpec } from './shared';
import { terrainArrays } from './textures';

let arrays: ReturnType<typeof terrainArrays> | null = null;
export const getTerrainArrays = () => (arrays ??= terrainArrays());

/** GPU-displaced terrain: one instanced grid per LOD, heights and material weights sampled from textures. */
export class TerrainRenderer {
  group = new THREE.Group(); heightTex: THREE.DataTexture; splatA: THREE.DataTexture; splatB: THREE.DataTexture; private zoneTex: THREE.DataTexture; private lods: THREE.InstancedMesh[] = []; private patches: { x: number; z: number; box: THREE.Box3 }[] = []; private size: number; private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private m = new THREE.Matrix4(); material: THREE.MeshStandardMaterial; uni: Record<string, THREE.IUniform>;
  constructor(world: World, public q: QualitySpec, segs = 64) {
    const t = world.terrain, n = t.n;
    this.heightTex = new THREE.DataTexture(t.h as Float32Array<ArrayBuffer>, n, n, THREE.RedFormat, THREE.FloatType); this.heightTex.minFilter = this.heightTex.magFilter = THREE.LinearFilter; this.heightTex.needsUpdate = true;
    const sp = (a: Uint8Array) => { const x = new THREE.DataTexture(a as Uint8Array<ArrayBuffer>, n, n, THREE.RGBAFormat); x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.generateMipmaps = true; x.needsUpdate = true; return x; }; this.splatA = sp(t.a); this.splatB = sp(t.b);
    const Z = world.zones, zn = Z ? Z.n : 1; this.zoneTex = new THREE.DataTexture((Z ? Z.d : new Uint8Array(4)) as Uint8Array<ArrayBuffer>, zn, zn, THREE.RGBAFormat); this.zoneTex.minFilter = this.zoneTex.magFilter = THREE.LinearFilter; this.zoneTex.needsUpdate = true;
    const A = getTerrainArrays(); this.size = segs * t.cell;
    this.uni = { uH: { value: this.heightTex }, uSA: { value: this.splatA }, uSB: { value: this.splatB }, uCol: { value: A.color }, uNor: { value: A.normal }, uMap: { value: new THREE.Vector4(t.o, t.size, t.cell, n) }, uTime: U.uTime, uWet: U.uWet, uSnow: U.uSnow, uCam: U.uCam, uPool: U.uPool, uPoolT: U.uPoolT, uRainOn: U.uRainOn, uZones: { value: this.zoneTex } };
    const VERT = `uniform sampler2D uH; uniform vec4 uMap; attribute float skirt; varying vec3 vWP;\nfloat hgt(vec2 p){ return texture2D(uH,((p-uMap.x)/uMap.z+.5)/uMap.w).r; }`;
    const DISP = `vec4 ip=instanceMatrix*vec4(position,1.); ip.y=hgt(ip.xz)-skirt*instanceMatrix[1][1]; vWP=ip.xyz; vec3 transformed=vec3(ip.x,ip.y,ip.z);`;
    const strip = (v: string) => v.replace('#include <begin_vertex>', DISP).replace('#include <project_vertex>', 'vec4 mvPosition=modelViewMatrix*vec4(transformed,1.); gl_Position=projectionMatrix*mvPosition;').replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\n vec4 worldPosition=modelMatrix*vec4(transformed,1.);\n#endif');
    const mat = (this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }));
    mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.uni); s.vertexShader = strip(s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT)).replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2D uH,uSA,uSB,uZones; uniform sampler2DArray uCol,uNor; uniform vec4 uMap; uniform float uWet,uSnow; uniform vec3 uCam; varying vec3 vWP; ${NOISE_GLSL}${POOL_GLSL}
float hgt(vec2 p){ return texture2D(uH,((p-uMap.x)/uMap.z+.5)/uMap.w).r; }
float tRough=1.; vec3 tNor=vec3(0.,1.,0.); float tAO=1.;
vec3 terrain(){
  vec2 uv=((vWP.xz-uMap.x)/uMap.z+.5)/uMap.w; float e=max(uMap.z,.6); vec3 N=normalize(vec3(hgt(vWP.xz-vec2(e,0.))-hgt(vWP.xz+vec2(e,0.)),2.*e,hgt(vWP.xz-vec2(0.,e))-hgt(vWP.xz+vec2(0.,e))));
  vec4 a=texture2D(uSA,uv),b=texture2D(uSB,uv); float w[8]; w[0]=a.r;w[1]=a.g;w[2]=a.b;w[3]=a.a;w[4]=b.r;w[5]=b.g;w[6]=b.b;w[7]=b.a;
  float dist=length(vWP-uCam); vec2 P=vWP.xz; float steep=smoothstep(.72,.5,N.y); if(steep>.5) P=abs(N.x)>abs(N.z)?vWP.zy:vWP.xy;
  float far=smoothstep(14.,70.,dist); vec2 dx=dFdx(P),dy=dFdy(P); vec3 col=vec3(0.),nn=vec3(0.); float tot=0.,ro=0.,ao=0.; float mac=fbm2(vWP.xz*.021)*1.15, mic=vn(vWP.xz*.37);
  for(int i=0;i<8;i++){ if(w[i]<.012) continue; float sc=i==4?.16:i==7?.32:.42; vec3 q=vec3(P*sc,float(i)); vec4 c=textureGrad(uCol,q,dx*sc,dy*sc); vec4 m=textureGrad(uNor,q,dx*sc,dy*sc);
    if(far>.01){ float s2=sc*.137; vec4 c2=textureGrad(uCol,vec3(P.yx*s2+.37,float(i)),dx.yx*s2,dy.yx*s2),m2=textureGrad(uNor,vec3(P.yx*s2+.37,float(i)),dx.yx*s2,dy.yx*s2); c=mix(c,c2,far*.65); m=mix(m,m2,far*.6); }
    vec3 cc=pow(c.rgb,vec3(2.2)); if(i==0) cc*=mix(vec3(.8,.92,.7),vec3(1.3,1.12,.82),mac); else if(i!=5) cc*=.72+mac*.55;
    float hw=w[i]*w[i]*(c.a+.18); tot+=hw; col+=cc*hw; nn+=vec3((m.xy*2.-1.),0.)*hw; ro+=m.z*hw; ao+=m.w*hw; }
  tot=max(tot,1e-4); col/=tot; nn/=tot; ro/=tot; ao/=tot; 
  float mudw=w[2]; vec4 zn=texture2D(uZones,(vWP.xz-uMap.x)/uMap.y); float detail=1.-smoothstep(25.,60.,dist), pit=vn(vWP.xz*5.3)*.6+vn(vWP.xz*13.)*.4;
  // the kinds of ground the tyres can tell apart: loose stone, heavy clay, sandy mud, and waterlogged soil
  float gv=zn.r*w[1]; if(gv>.02){ vec2 gq=vWP.xz*27.+vec2(pit*1.7,pit*-1.3), gi=floor(gq), gf=fract(gq); float md=9.; vec2 mid=gi; for(int gy=-1;gy<=1;gy++) for(int gx=-1;gx<=1;gx++){ vec2 g=vec2(float(gx),float(gy)); vec2 o=vec2(h21(gi+g),h21(gi+g+31.7)); vec2 r=g+o-gf; float d=dot(r,r); if(d<md){ md=d; mid=gi+g; } } float st=h21(mid+3.), dome=1.-smoothstep(.0,.42,md); vec3 sc=mix(vec3(.13,.115,.1),vec3(.34,.32,.29),st)*(.45+.65*dome); float k=smoothstep(.25,.6,gv+(pit-.5)*.35); col=mix(col,mix(sc,vec3(.28,.265,.245),far),k); nn=mix(nn,vec3((st-.5)*1.3,(h21(mid+9.)-.5)*1.3,0.)*detail,k); ro=mix(ro,.85,k); ao=mix(ao,.4+.6*dome,k*detail); }
  if(mudw>.02){ float th=zn.g*mudw, sa=zn.b*mudw, wa=zn.a*mudw; col=mix(col,col*vec3(.62,.5,.42),smoothstep(.3,.6,th)); ao*=1.-.35*smoothstep(.3,.6,th)*(1.-pit)*detail; ro=mix(ro,.5,smoothstep(.3,.6,th)*.6); col=mix(col,col*vec3(1.75,1.7,1.5)+vec3(.035,.026,.012),smoothstep(.3,.6,sa)); ro=mix(ro,.8,smoothstep(.3,.6,sa)*.5);
    float bw=smoothstep(.38,.62,wa+(.5-pit)*.3); col=mix(col,col*vec3(.55,.6,.55),smoothstep(.2,.5,wa)); col=mix(col,vec3(.045,.038,.024),bw*.75); ro=mix(ro,.045,bw); nn*=1.-bw*.95; } float wet=clamp(uWet+mudw*.35,0.,1.); col*=1.-.42*uWet*(1.-w[5])-.12*mudw; ro=mix(ro,.42,wet*.6*(1.-w[5]));
  float pD=poolD(vWP.xz), pf=step(.985,N.y)*(1.-w[5]), pd=smoothstep(0.,.018,pD)*pf; col*=1.-.3*smoothstep(-.045,0.,pD)*smoothstep(.96,.985,N.y)*step(.02,uPool)*(1.-w[5]); vec3 pw=mix(col*.55,vec3(.11,.08,.05)*(.6+mudw*.5),smoothstep(0.,.14,pD)*.7); col=mix(col,pw,pd); ro=mix(ro,.035,pd); nn*=1.-pd*.97; if(pd>.02&&dist<26.&&uRainOn>.03) nn+=vec3(ripple(vWP.xz)*.5*pd,0.);
  float sn=smoothstep(.3,.62,uSnow*1.45*smoothstep(.55,.85,N.y)+mic*.3-.22)*step(.02,uSnow); col=mix(col,vec3(.8,.84,.9)*(.9+mac*.12),sn); ro=mix(ro,.72,sn); nn*=1.-.6*sn;
  vec3 T=normalize(cross(vec3(0.,0.,1.),N)),B=cross(N,T); tNor=normalize(N+(T*nn.x+B*nn.y)*(1.-far*.45)); tRough=clamp(ro,.02,1.); tAO=mix(1.,ao,.75); return col*mix(1.,ao,.35);
}`).replace('#include <color_fragment>', 'diffuseColor.rgb=terrain();').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=tRough;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(tNor,0.)).xyz);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=tAO; reflectedLight.indirectSpecular*=tAO;'); };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.uni); s.vertexShader = strip(s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT)); };
    const cnt = Math.ceil((n - 1) / segs);
    for (let j = 0; j < cnt; j++) for (let i = 0; i < cnt; i++) { let lo = 1e9, hi = -1e9; const st = Math.max(1, segs >> 4); for (let b = j * segs; b <= Math.min(n - 1, (j + 1) * segs); b += st) for (let a = i * segs; a <= Math.min(n - 1, (i + 1) * segs); a += st) { const h = t.h[b * n + a]; lo = Math.min(lo, h); hi = Math.max(hi, h); } const x = t.o + i * this.size, z = t.o + j * this.size; this.patches.push({ x, z, box: new THREE.Box3(new THREE.Vector3(x, lo - 3, z), new THREE.Vector3(x + this.size, hi + 3, z + this.size)) }); }
    for (let l = 0; l < 4; l++) { const g = grid(segs >> l), im = new THREE.InstancedMesh(g, mat, this.patches.length); im.customDepthMaterial = depth; im.castShadow = l === 0; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.lods.push(im); this.group.add(im); }
  }
  update(cam: THREE.PerspectiveCamera) {
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm); const c = [0, 0, 0, 0], S = this.size, p = cam.position;
    for (const q of this.patches) { const dx = Math.max(q.x - p.x, 0, p.x - q.x - S), dz = Math.max(q.z - p.z, 0, p.z - q.z - S), dy = Math.max(q.box.min.y - p.y, 0, p.y - q.box.max.y), d = Math.hypot(dx, dy, dz); if (d > S * 0.5 && !this.fr.intersectsBox(q.box)) continue; const base = Math.min(S, 90) * this.q.lod, l = d < base * 1.1 ? 0 : d < base * 3 ? 1 : d < base * 7 ? 2 : 3; this.m.makeScale(S, Math.max(1, S * 0.012 * (l + 1)), S); this.m.setPosition(q.x, 0, q.z); this.lods[l].setMatrixAt(c[l]++, this.m); }
    this.lods.forEach((m, i) => { m.count = c[i]; m.instanceMatrix.needsUpdate = true; });
  }
  dispose() { this.heightTex.dispose(); this.splatA.dispose(); this.splatB.dispose(); this.zoneTex.dispose(); this.lods.forEach((l) => { l.geometry.dispose(); l.dispose(); }); this.material.dispose(); }
}
/** Unit grid in XZ with a skirt ring that hides cracks between LODs. */
function grid(s: number) {
  const p: number[] = [], k: number[] = [], ix: number[] = [], W = s + 3; for (let j = -1; j <= s + 1; j++) for (let i = -1; i <= s + 1; i++) { const e = i < 0 || j < 0 || i > s || j > s; p.push(Math.min(s, Math.max(0, i)) / s, 0, Math.min(s, Math.max(0, j)) / s); k.push(e ? 1 : 0); }
  for (let j = 0; j < W - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; ix.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('skirt', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(ix); return g;
}
