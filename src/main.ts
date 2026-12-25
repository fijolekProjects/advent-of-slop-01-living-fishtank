import * as T from 'three';
import { animal, backdrop, setView, time, motes } from './water';
import { Giant, Shoal, type Meal } from './swim';

document.body.style.background = 'center / cover url(./kuroshio.webp)';
const canvas = document.querySelector('canvas')!;
const hint = document.querySelector('#hint')!;
const status = document.querySelector('#status')!;
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(26, 1, 0.1, 80);
camera.position.set(0, 5, 26);
scene.add(backdrop, motes);
let meal: Meal | undefined;
const count = 76;
const bits = Array.from({ length: count }, () => new T.Vector3());
const pellets = new T.InstancedMesh(new T.IcosahedronGeometry(0.034, 1), new T.MeshBasicMaterial(), count);
const matrix = new T.Matrix4();
const temp = new T.Vector3(),
  mouth = new T.Vector3();
const ring = new T.Mesh(
  new T.RingGeometry(0.97, 1, 80),
  new T.MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0xbcecff }),
);
pellets.frustumCulled = false;
pellets.visible = ring.visible = false;
scene.add(pellets, ring);
function feed(x: number, y: number) {
  const pos = new T.Vector3((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight, 0.5).unproject(camera);
  pos
    .sub(camera.position)
    .multiplyScalar((1.1 - camera.position.z) / pos.z)
    .add(camera.position);
  pos.y = T.MathUtils.clamp(pos.y, 1.58, 9.52);
  meal = { point: pos, age: 0 };
  hint.classList.remove('visible');
  ring.position.copy(pos);
  ring.visible = pellets.visible = true;
  bits.forEach((v, i) => {
    v.set(Math.random() - 0.5, Math.random() - 0.45, Math.random() - 0.5);
    pellets.setColorAt(i, new T.Color(i % 3 === 0 ? 0xffb378 : 0xffe6b2));
  });
  pellets.instanceColor!.needsUpdate = true;
}
function drift(dt: number, shoal: Shoal, shark: Giant) {
  if (!meal) return;
  const { point } = meal;
  const age = (meal.age += dt);
  point.y = Math.max(1.38, point.y - 0.105 * dt);
  ring.scale.setScalar(0.05 + age * 0.95);
  ring.material.opacity = Math.max(0, 0.82 - age * 1.25);
  ring.visible = age < 0.7;
  const body = shark.body.group;
  mouth.set(-5.65, 0, 0).multiplyScalar(body.scale.x).applyQuaternion(body.quaternion).add(body.position);
  bits.forEach((v, i) => {
    if (v.z > 2) return;
    temp
      .copy(v)
      .multiplyScalar(0.16 + Math.min(1.1, age * 1.55) + age * 0.088)
      .add(point);
    temp.x += 0.12 * Math.sin(age * 2 + i);
    const eaten =
      age > 0.55 &&
      (temp.distanceToSquared(mouth) < 0.75 || shoal.fish.some((f) => f.p.distanceToSquared(temp) < 0.059));
    const size = eaten
      ? 0
      : Math.min(1, Math.max(0, 9 + i * 0.028 - age)) * (0.5 + 0.7 * Math.abs(Math.sin(i)));
    if (!size) v.z = 5;
    pellets.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(temp));
  });
  pellets.instanceMatrix.needsUpdate = true;
  if (age > 11.2) {
    pellets.visible = false;
    meal = undefined;
  }
}

async function start() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const resolution = new T.Vector2();
  let quality = 1,
    frames = 0,
    elapsed = 0;
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(0.229 * Math.min(1, 2 / camera.aspect)));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      quality * Math.min(1.75, devicePixelRatio, Math.sqrt(3300000 / (innerWidth * innerHeight))),
    );
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.getDrawingBufferSize(resolution);
    setView(resolution.x, resolution.y);
  }
  resize();
  window.addEventListener('resize', resize);
  const [shark, ray, fish] = await Promise.all([animal('shark'), animal('manta'), animal('sardine')]);
  const shoal = new Shoal(fish);
  scene.add(shoal.mesh);
  const giants = [shark, ray, ray, ray].map((body, i) => {
    const pose = { phase: { value: 0 }, turn: { value: 0 } };
    const group = body.group.clone();
    group.traverse((o) => {
      if (o instanceof T.Mesh) {
        const m = o.material.clone();
        m.uniforms = { ...o.material.uniforms, ...pose };
        o.material = m;
      }
    });
    scene.add(group);
    return new Giant({ ...body, group, pose }, i);
  });
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.max(0, Math.min(0.066, (now - last) / 1000));
    last = now;
    if (document.hidden) return;
    // Reduce fill cost on slower GPUs without changing tank coordinates.
    frames++;
    elapsed += dt;
    if (elapsed > 2.5) {
      if (frames / elapsed < 28 && quality > 0.7) {
        quality *= 0.83;
        resize();
      }
      frames = elapsed = 0;
    }
    time.value += dt;
    drift(dt, shoal, giants[0]!);
    giants.forEach((g) => g.update(dt, meal, camera.aspect));
    shoal.update(dt, giants, meal);
    renderer.render(scene, camera);
    canvas.dataset.state = meal ? 'feeding' : 'swimming';
  });
  canvas.addEventListener('click', (e) => feed(e.clientX, e.clientY));
  canvas.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.code === 'Space') && !e.repeat) {
      e.preventDefault();
      feed(innerWidth / 2, innerHeight * 0.38);
    }
  });
  hint.textContent = matchMedia('(pointer:coarse)').matches ? 'Tap to feed' : 'Click to feed';
  hint.classList.add('visible');
  setTimeout(() => hint.classList.remove('visible'), 5200);
}
start().catch((e) => {
  console.error(e);
  status.textContent = 'The aquarium could not load. Check WebGL and reload the page.';
});
