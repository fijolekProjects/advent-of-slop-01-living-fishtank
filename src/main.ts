import * as T from 'three';
import { Creations } from './creations';
import { SurfaceFeed } from './feeding';
import { studio } from './studio';
import { Gallery } from './gallery';
import { animal, backdrop, setView, time, motes } from './water';
import { Giant, Shoal, type Meal } from './swim';

document.body.style.background = 'center / cover url(./gallery.webp)';
const canvas = document.querySelector('canvas')!;
const hint = document.querySelector('#hint')!;
const status = document.querySelector('#status')!;
const scene = new T.Scene();
const creations = new Creations(scene);
const camera = new T.PerspectiveCamera(26, 1, 0.1, 80);
camera.position.set(0, 2.4, 26);
scene.add(backdrop, motes);
let meal: Meal | undefined;
const count = 108;
const bits = Array.from({ length: count }, () => new T.Vector3());
const pellets = new T.InstancedMesh(
  new T.IcosahedronGeometry(0.026, 0),
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
    varying vec3 color;
    varying float opacity;
    void main(){
      float i=float(gl_InstanceID);
      vec3 local=position*vec3(.69+.26*sin(i),1.,.51);
      vec3 p=(instanceMatrix*vec4(local,1.)).xyz;
      color=mix(vec3(.21,.125,.068),vec3(.72,.54,.32),fract(i*.618))*(.77+.28*normal.y);
      opacity=(.6+.21*cos(i*17.))*smoothstep(-2.,1.7,p.z);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
    varying vec3 color;
    varying float opacity;
    void main(){
      gl_FragColor=vec4(color,opacity);
      #include <colorspace_fragment>
    }`,
  }),
  count,
);
const matrix = new T.Matrix4(),
  pelletScale = new T.Vector3();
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
  bits.forEach((v) => {
    v.set((Math.random() + Math.random() - 1) * 0.77, Math.random() - 0.46, Math.random() - 0.5);
  });
}
function drift(dt: number, shoal: Shoal, shark: Giant) {
  if (!meal) return;
  const { point } = meal;
  const age = (meal.age += dt);
  point.y = Math.max(1.38, point.y - 0.105 * dt);
  ring.scale.setScalar(0.05 + age * 0.95);
  ring.material.opacity = Math.max(0, 0.49 - age * 0.93);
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
    temp.y += 0.05 * Math.cos(3 * age + i) - age * 0.073 * Math.sin(i);
    const eaten =
      age > 0.55 &&
      (temp.distanceToSquared(mouth) < 0.75 ||
        creations.eats(temp) ||
        shoal.fish.some((f) => f.p.distanceToSquared(temp) < 0.059));
    const size = eaten
      ? 0
      : Math.min(1, Math.max(0, 9 + i * 0.028 - age)) * (0.5 + 0.7 * Math.abs(Math.sin(i)));
    if (!size) v.z = 5;
    pellets.setMatrixAt(
      i,
      matrix
        .makeRotationZ(i * 7 + age * 0.9)
        .scale(pelletScale.setScalar(size))
        .setPosition(temp),
    );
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
    // Look up through the gallery window with the same off-axis view as Blender.
    camera.projectionMatrix.elements[9] = camera.projectionMatrix.elements[5] * 0.1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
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
  const gallery = new Gallery(scene);
  studio(creations);
  const exhibit = document.querySelector<HTMLDetailsElement>('#exhibit')!;
  document.querySelector('#dock')!.addEventListener('click', () => (exhibit.open = false));
  canvas.addEventListener('pointerdown', () => (exhibit.open = false));
  const show = new SurfaceFeed(scene, giants[0]!);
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
    giants.forEach((g) => g.update(dt, show.active && !g.id ? undefined : meal, camera.aspect));
    show.update(dt, camera, resolution.y);
    shoal.update(dt, giants, meal);
    creations.update(dt, meal, camera.aspect, giants);
    gallery.update(
      time.value,
      dt,
      giants[0]!.body.group.position,
      show.active && show.focus.age > 0 ? show.focus : meal,
      camera.aspect,
    );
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
