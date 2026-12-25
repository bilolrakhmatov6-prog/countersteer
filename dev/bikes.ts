import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BikeModel } from '../src/render/bike';
import { bikeById } from '../src/data/bikes';
import { RiderModel } from '../src/render/rider';
import { defaultOutfit } from '../src/data/outfit';
import { Motorcycle, newHit } from '../src/sim/Motorcycle';
import { resolveSpec } from '../src/sim/spec';
import { stockBuild } from '../src/data/parts';
const P = new URLSearchParams(location.search), ids = (P.get('ids') ?? 'yamaha-mt-07').split(','), cols = +(P.get('cols') ?? 1), az = +(P.get('az') ?? 60), el = +(P.get('el') ?? 8), zoom = +(P.get('zoom') ?? 1), W = innerWidth, H = innerHeight;
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true }); r.setSize(W, H); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.setScissorTest(true);
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture, rows = Math.ceil(ids.length / cols), w = W / cols, h = H / rows;
ids.forEach((id, i) => { const s = new THREE.Scene(); s.background = new THREE.Color('#d9d8d4'); s.environment = env; s.environmentIntensity = 0.8; const l = new THREE.DirectionalLight(0xffffff, 2.4); l.position.set(3, 5, 2); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 }); s.add(l); const f = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c9c8c4', roughness: 0.8 })); f.receiveShadow = true; s.add(f);
  const b = stockBuild(bikeById(id)); for (const kv of (P.get('parts') ?? '').split(';').filter(Boolean)) { const [k, v] = kv.split(':'); (b.parts as any)[k] = v; } if (P.get('g')) b.paint.graphic = P.get('g')!; const m = new BikeModel(b, 1, false); m.pose(+(P.get('st') ?? 0), 0, 0, 0.3, 0.3); m.uMud.value = +(P.get('mud') ?? 0); s.add(m.root);
  if (P.get('rider')) { const rd = new RiderModel(defaultOutfit(), bikeById(id).cat, 1), sp = resolveSpec(b); const fake: any = { speed: +(P.get('v') ?? 15), lean: +(P.get('lean') ?? 0), c: { stand: !!P.get('stand'), throttle: 1 }, air: 0, lastAir: 0, landG: 0, front: { load: sp.mass * 4.9 }, rear: { load: sp.mass * 4.9 }, spec: sp, riderShift: +(P.get('shift') ?? 0), steerAngle: +(P.get('st') ?? 0), gLong: 0, crashed: false }; for (let q = 0; q < 200; q++) rd.sync(fake, m, 0.02, 0, 0); m.body.add(rd.root); m.root.rotation.z = fake.lean; }
  const c = new THREE.PerspectiveCamera(24, w / h, 0.1, 50), a = az * Math.PI / 180, e = el * Math.PI / 180, d = 4.9 / zoom; const t = new THREE.Vector3(+(P.get('tx') ?? 0), +(P.get('ty') ?? 0.6), +(P.get('tz') ?? 0)); c.position.set(Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d).add(t); c.lookAt(t); r.setViewport((i % cols) * w, H - (Math.floor(i / cols) + 1) * h, w, h); r.setScissor((i % cols) * w, H - (Math.floor(i / cols) + 1) * h, w, h); r.render(s, c); let tri = 0; m.root.traverse((o: any) => { if (o.isMesh) tri += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); console.log(id, 'tris', tri); });
(window as any).ready = true;
