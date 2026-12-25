import * as T from 'three';
import { animal, time, feeding } from './water';

const V = T.Vector3;
const clamp = T.MathUtils.clamp;
const { sin, cos, exp, abs, PI } = Math;
type Body = Awaited<ReturnType<typeof animal>>;
export type Meal = { point: T.Vector3; age: number };

export class Giant {
  inverse = new T.Quaternion();
  angle = 0;
  pitch = 0;
  phase = 0;
  constructor(
    readonly body: Body,
    readonly id: number,
  ) {
    this.angle = [-0.047, -1.02, 2.57, -2.48][id]!;
    this.phase = [2.1, 2.97, 3.64, 4.35][id]!;
  }
  update(dt: number, meal: Meal | undefined, aspect: number) {
    const { group, pose } = this.body;
    const t = time.value,
      i = this.id;
    const mobile = clamp(aspect / 1.48, 0.53, 1);
    if (i === 0) {
      const theta = this.angle;
      const radius = 9.18 * mobile * mobile;
      const depth = 8.1 * mobile;
      const x = -radius * sin(theta),
        z = -0.95 + depth * (cos(theta) - 1) + 2.95 * sin(theta);
      const dx = -radius * cos(theta),
        dz = -depth * sin(theta) + 2.95 * cos(theta);
      const yaw = Math.atan2(dz, -dx);
      const scale = mobile * 0.968;
      const front = cos(theta) > 0.3;
      const reach =
        meal && front
          ? Math.hypot(
              meal.point.x - x + 5.25 * scale * cos(yaw) * cos(this.pitch),
              meal.point.z - z - 5.25 * scale * sin(yaw),
            )
          : 99;
      const interest = meal ? clamp((4.6 - reach) / 3.2, 0, 1) * clamp((10 - meal.age) / 3, 0, 1) : 0;
      const speed = (0.74 + 0.08 * sin(t * 0.4)) * (1 - 0.81 * interest) * (0.55 + 0.45 * mobile);
      this.angle += (dt * speed) / Math.max(4.5, Math.hypot(dx, dz));
      this.phase += dt * (1.16 + 0.29 * speed);
      // A whale shark feeds with its mouth up. Limit the tilt to keep the snout underwater.
      const rise = meal ? clamp((meal.point.y - 5.3) / (5.85 * scale), -0.47, 0.71) : 0;
      this.pitch += (interest * rise - this.pitch) * (1 - exp(-dt * 1.25));
      group.scale.setScalar(scale);
      group.position.set(
        x,
        5.29 + 0.62 * sin(theta * 2 - 0.2) + 1.18 * (1 - cos(theta)) + 0.38 * this.pitch,
        z,
      );
      group.rotation.set(
        0.08 * sin(theta * 2) + 0.04 * sin(t * 0.6),
        yaw,
        -this.pitch - 0.066 + 0.018 * cos(t * 0.46),
        'YZX',
      );
      pose.phase.value = this.phase;
      const curvature =
        (dx * (-depth * cos(theta) - 2.95 * sin(theta)) - dz * radius * sin(theta)) / Math.hypot(dx, dz) ** 3;
      pose.turn.value = clamp(-curvature * 0.69, -0.082, 0.082) * scale;
    } else {
      const a = this.angle;
      const rx = [0, 6.25, 6.25, 8.7][i]! * mobile;
      const center = [0, 1.32, -3.54, 3.91][i]! * mobile;
      const depth = [0, 6.15, 4.7, 5.1][i]!;
      const dir = i === 3 ? -1 : 1;
      // The foreground manta slows and banks deeper as the shark rises.
      const yieldToShark = i === 2 ? 0 : feeding.upright.value;
      this.angle +=
        ((1 - (i === 1 ? 0.79 : 0.61) * yieldToShark) * (dir * dt * (0.61 + 0.09 * i))) /
        Math.hypot(rx * cos(a), depth * sin(a));
      this.phase += dt * (1.14 + 0.15 * i + 0.1 * sin(0.5 * t + i));
      const yaw = Math.atan2(-depth * sin(a) * dir, rx * cos(a) * dir);
      // Keep the low mantas below the silhouette on the far sweep.
      const y = [0, 2.95, 4.07, 8.5][i]! + 0.32 * sin(1.7 * a + i * 2.7 - 2.6) + 0.18 * sin(t * 0.38 + i);
      group.position.set(
        center - rx * sin(a) + yieldToShark * mobile * (i === 1 ? 1.55 : 2.68),
        y,
        -2.7 - i * 1.58 + depth * cos(a) - 3.4 * yieldToShark,
      );
      group.scale.setScalar([0, 1.4, 1.22, 1.48][i]! * mobile);
      group.rotation.set(
        0.205 * sin(a * 2 + i) - 0.09 * dir,
        yaw - 0.42 * yieldToShark,
        -(i === 1 ? 0.44 : 0.28) * cos(a * 1.32 + i) + 0.05 * sin(this.phase),
        'YZX',
      );
      pose.phase.value = this.phase;
    }
    this.inverse.copy(group.quaternion).invert();
  }
}

const random = (spread: number) => (Math.random() - 0.5) * spread;
const schoolCenters = [
  [-7, 8, 7, 130],
  [8, 5.8, 8, 115],
  [-3, 2.65, 6, 110],
  [3, 7, 12, 74],
  [3, 2.16, 2, 14],
  [-9, 4.5, 2, 12],
] as const;
const count = schoolCenters.reduce((s, c) => s + c[3], 0);
type Fish = { p: T.Vector3; v: T.Vector3; yaw: number; size: number; school: number; offset: T.Vector3 };
const delta = new V(),
  target = new V(),
  push = new V(),
  alignment = new V(),
  transform = new T.Object3D();
export class Shoal {
  mesh: T.InstancedMesh;
  fish: Fish[] = [];
  constructor(model: Body) {
    const part = model.pieces[0]!;
    this.mesh = new T.InstancedMesh(part.geometry, part.material, count);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    schoolCenters.forEach(([x, y, d, n], school) => {
      for (let j = 0; j < n; j++) {
        const lateral = random(8.7);
        const spread = 0.37 + 0.63 * Math.cos(lateral * 0.36);
        const offset = new V(
          lateral,
          spread * (random(1.64) + random(0.96)) + 0.42 * sin(j),
          random(5.3) + random(1.65),
        );
        const size = (school > 3 ? 0.39 : 0.154) * (0.8 + Math.random() * 1.48);
        this.fish.push({
          yaw: school % 2 ? 0 : PI,
          p: new V(x, y, -d).add(offset),
          v: new V(school % 2 ? -0.72 : 0.72, random(0.14), random(0.15)),
          offset,
          size,
          school,
        });
      }
    });
  }
  update(dt: number, giants: Giant[], meal?: Meal) {
    const t = time.value;
    const surface = feeding.upright.value;
    this.fish.forEach((fish, i) => {
      const { p, v, size, school: k, offset } = fish;
      const [x, y, d] = schoolCenters[k]!;
      const a = t * (0.084 + k * 0.007) + Math.asin(x / 11);
      const u = k % 2 ? PI - 2 * Math.asin(x / 11) + a : a;
      target.set(
        11 * sin(u) + offset.x + 0.5 * sin(i * 2.35 + t * 0.81),
        y + 0.68 * sin(u * 3 + offset.x * 0.55) + offset.y + 0.29 * cos(i + t * 0.83),
        -d + 2.25 * sin(u * 2 + 0.23 * offset.x) + offset.z + 0.67 * sin(i + u * 5),
      );
      // Part of the upper school follows the krill from below.
      if (surface > 0 && k === 0 && i % 4 !== 0) {
        target.lerp(
          delta.set(
            -3.9 + offset.x * 0.59 + 0.65 * sin(t * 1.14 + i),
            8.65 + offset.y * 0.83 + 0.37 * cos(t + i),
            -3 + offset.z * 0.69,
          ),
          surface,
        );
      }
      const feeding = meal && meal.age < 9 && (i % 5 === 0 || p.distanceToSquared(meal.point) < 35);
      if (feeding) {
        const orbit = i * 4.74 + t * (1.4 + 0.23 * sin(i));
        const r = 0.24 + abs(sin(i * 0.77)) * 0.93;
        target.copy(meal.point).add(delta.set(r * cos(orbit), r * 0.62 * sin(orbit), 0.77 * sin(i * 3 + t)));
      }
      const speed = feeding ? 3.5 : 0.73 + size * 0.58;
      target.sub(p).multiplyScalar(feeding ? 3.4 : 0.75);
      if (!feeding) target.x += cos(u) * (0.82 + 0.22 * sin(t * 0.71 + i));
      target.clampLength(0, speed);
      push.setScalar(0);
      alignment.setScalar(0);
      let neighbors = 0;
      // Nearest schoolmates steer together, keeping a body length of space.
      for (let j = 0; j < this.fish.length; j++) {
        if (j === i) continue;
        const other = this.fish[j]!;
        const dx = p.x - other.p.x;
        if (abs(dx) > 1.25) continue;
        const q = delta.subVectors(p, other.p).lengthSq();
        if (q < 1.6 && k === other.school) {
          alignment.add(other.v);
          neighbors++;
        }
        if (q < size * size * 0.85) push.addScaledVector(delta, 0.12 / (q + 0.004));
      }
      if (neighbors && !feeding) target.lerp(alignment.divideScalar(neighbors), 0.29);
      for (const g of giants) {
        delta.subVectors(p, g.body.group.position).applyQuaternion(g.inverse);
        const s = g.body.group.scale.x;
        delta.x -= clamp(delta.x, -4.6 * s, 4.6 * s) * (g.id ? 0 : 1);
        if (g.id) delta.z -= clamp(delta.z, -1.34 * s, 1.34 * s);
        const gap = (g.id ? 0.91 : 1.55) * s * (feeding ? 0.68 : 1);
        if (delta.lengthSq() < gap * gap)
          push.add(delta.applyQuaternion(g.body.group.quaternion).setLength((gap - delta.length()) * 3));
      }
      target.add(push).clampLength(0, speed * 1.4);
      v.lerp(target, 1 - exp(-dt * (feeding ? 3.5 : 1.85)));
      p.addScaledVector(v, dt);
      p.y = clamp(p.y, 0.62, 9.52);
      transform.position.copy(p);
      const yawError = Math.atan2(v.z, -v.x) - fish.yaw;
      const turn = Math.atan2(sin(yawError), cos(yawError));
      fish.yaw += clamp(turn, -dt * 5.5, dt * 5.5);
      const pitch = clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -1.15, 1.15);
      transform.rotation.set(0.42 * sin(i + t * 1.56) + 0.18 * turn, fish.yaw, pitch, 'YZX');
      transform.scale.setScalar(size);
      transform.updateMatrix();
      this.mesh.setMatrixAt(i, transform.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
