import * as T from 'three';
import type { Meal } from './swim';

const V = T.Vector3;
const { sin, cos, PI } = Math;
const up = new V(0, 1, 0);
const { clamp, smoothstep } = T.MathUtils;
const tau = 2 * PI;
type Style = 'cap' | 'bun' | 'hood' | 'bob' | 'pack' | 'coat' | 'ponytail' | 'brim';
type Role = 'photo' | 'point' | 'watch' | 'chat' | 'walk';
type Visitor = [number, number, number, number, Style, Role];
// Position along the rail, distance from glass, height, resting yaw, clothing, action.
const people: Visitor[] = [
  [-8.44, 5.9, 1.71, 0.8, 'hood', 'watch'],
  [-7.62, 5.28, 1.24, 0.54, 'cap', 'point'],
  [-6.31, 6.21, 1.64, 0.72, 'ponytail', 'watch'],
  [-4.6, 5.34, 1.28, -0.38, 'coat', 'watch'],
  [-4.12, 5.62, 1.86, 0.13, 'pack', 'watch'],
  [-3.37, 5.4, 1.65, -0.66, 'bun', 'photo'],
  [-0.96, 5.47, 1.16, 0.65, 'hood', 'point'],
  [-0.48, 5.86, 1.63, -0.69, 'brim', 'watch'],
  [1.71, 5.5, 1.81, 0.58, 'cap', 'chat'],
  [2.26, 5.76, 1.67, -0.76, 'bob', 'chat'],
  [4.67, 5.3, 1.22, -0.86, 'ponytail', 'point'],
  [5.46, 5.88, 1.74, -0.72, 'pack', 'photo'],
  [6.64, 6.04, 1.65, -0.28, 'bun', 'watch'],
  [8.3, 5.76, 1.78, -0.9, 'coat', 'watch'],
  [0, 7.8, 1.78, 1.57, 'pack', 'walk'],
  [0, 7.43, 1.61, -1.57, 'ponytail', 'walk'],
];

// The backlit crowd uses shared geometry with a faint blue edge facing the tank.
const material = new T.ShaderMaterial({
  vertexShader: `
 varying vec3 n;
 void main(){
  n=normalize(mat3(instanceMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
 }`,
  fragmentShader: `
 varying vec3 n;
 void main(){
  vec3 N=normalize(n);
  float edge=pow(1.-abs(N.z),3.);
  vec3 c=vec3(.00014,.00022,.00052)+vec3(.00028,.0011,.0024)*edge*(.58+.42*N.y);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`,
});
const transform = new T.Object3D();
const axis = new V();
function batch(geometry: T.BufferGeometry, capacity: number) {
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
}
function part(
  mesh: T.InstancedMesh,
  point: T.Vector3,
  w: number,
  h: number,
  d: number,
  rotation: T.Quaternion,
) {
  transform.position.copy(point);
  transform.scale.set(w, h, d);
  transform.quaternion.copy(rotation);
  transform.updateMatrix();
  mesh.setMatrixAt(mesh.count++, transform.matrix);
}
const section = [
  [0, 0.38],
  [0.94, 0.39],
  [0.99, 0.44],
  [0.94, 0.56],
  [0.98, 0.67],
  [1, 0.72],
  [1, 0.77],
  [0.94, 0.788],
  [0.74, 0.81],
  [0.32, 0.835],
  [0, 0.84],
];
// Taper sleeves and trousers over the joints so bending limbs stay connected.
function sleeve() {
  const profile = [
    [0, -0.59],
    [0.51, -0.55],
    [0.76, -0.49],
    [0.78, -0.34],
    [0.95, 0.05],
    [1, 0.37],
    [0.89, 0.48],
    [0.59, 0.55],
    [0, 0.58],
  ];
  return new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r!, y!)),
    12,
  );
}
function jacket() {
  const points = section.map(([x, y]) => new T.Vector2(x!, y!));
  return new T.LatheGeometry(points, 20);
}

export class Gallery {
  private soft = batch(new T.SphereGeometry(1, 12, 10), 480);
  private limbs = batch(sleeve(), people.length * 10);
  private coats = batch(jacket(), people.length);
  private phones = batch(new T.BoxGeometry(), people.length);
  private parts = [this.soft, this.limbs, this.coats, this.phones];
  private gaze = people.map(() => 0);
  private targets = people.map(() => new V(0, 5, 0));
  private pointing = people.map(() => 0);

  constructor(scene: T.Scene) {
    scene.add(...this.parts);
  }

  update(now: number, dt: number, shark: T.Vector3, meal: Meal | undefined, aspect: number) {
    for (const mesh of this.parts) mesh.count = 0;
    people.forEach(([start, z, h, base, style, role], i) => {
      const phase = i * 2.39;
      const t = now + phase;
      const child = h < 1.4;
      const walk = role === 'walk';
      let x = start;
      let stride = 0;
      let bob = 0;
      if (walk) {
        // A passerby crosses in a nearer aisle, with one full gait cycle per two steps.
        const right = base > 0;
        const speed = right ? 1.09 : 0.93;
        const elapsed = (now + (right ? 4.7 : 42)) % 67;
        const distance = elapsed * speed;
        if (distance > 24) return;
        x = (distance - 12) * Math.sign(base);
        const gait = (distance / (h * 0.73)) * tau;
        stride = sin(gait);
        bob = 0.013 * cos(2 * gait);
      }
      const turnToFood = meal
        ? smoothstep(meal.age, 0.1 + (i % 4) * 0.17, 1.3 + (i % 4) * 0.17) * (1 - smoothstep(meal.age, 6, 9))
        : 0;
      const focus = this.targets[i]!;
      const goal = meal ? shark.clone().lerp(meal.point, turnToFood) : shark;
      focus.lerp(goal, 1 - Math.exp(-dt * (2.5 + 0.47 * sin(phase))));
      const chat = role === 'chat' ? smoothstep(sin(now * 0.52), 0.08, 0.76) * (1 - turnToFood) : 0;
      const facing = Math.atan2(focus.x - x, z - focus.z);
      const look = walk
        ? base * 0.79
        : chat > 0
          ? T.MathUtils.lerp(facing, Math.sign(base) * 1.44, chat)
          : facing;
      const gaze = (this.gaze[i]! +=
        (look - this.gaze[i]!) * (1 - Math.exp(-dt * (1.72 + 0.33 * sin(phase)))));
      const shift = walk ? 0 : sin(t * 0.72) * 0.021 + 0.042 * Math.tanh(2.6 * sin(0.36 * t + phase));
      const yaw = walk ? base + 0.09 * stride : base * 0.65 + 0.35 * gaze + 0.065 * sin(0.64 * t);
      const pitch = walk
        ? 0.035 + 0.056 * sin(t * 0.93)
        : 0.07 +
          0.36 * clamp(Math.atan2(focus.y - 1, z - focus.z), 0, 1.4) * (1 - chat) +
          0.046 * sin(1.34 * t);
      const torso = new T.Quaternion().setFromEuler(new T.Euler(0.028 * sin(t * 0.73), -yaw, -shift, 'YXZ'));
      const head = new T.Quaternion().setFromEuler(
        new T.Euler(
          pitch - 0.3 * chat,
          -(yaw + clamp(gaze - yaw, -0.91, 0.91) + 0.093 * sin(t * 0.96)),
          -shift,
          'YXZ',
        ),
      );
      const floor = 2.4 + (26 - z) * (0.1 - 0.229 * Math.min(1, 2 / aspect)) - 0.4 - 0.035 * sin(phase);
      const origin = new V(x, floor + h * bob, z);
      const hipHeight = 0.495;
      const hip = origin.clone().add(new V(h * shift * 0.55, h * hipHeight, 0));
      const local = (a: number, b: number, c: number) =>
        new V(a, b - hipHeight, c).multiplyScalar(h).applyQuaternion(torso).add(hip);
      const neck = local(0, 0.84 + 0.004 * sin(t * 1.63), 0);
      const skull = (a: number, b: number, c: number) =>
        new V(a, b, c).multiplyScalar(h).applyQuaternion(head).add(neck);
      const oval = (p: T.Vector3, a: number, b: number, c: number, q = torso) =>
        part(this.soft, p, h * a, h * b, h * c, q);
      const limb = (from: T.Vector3, to: T.Vector3, r: number) => {
        axis.subVectors(to, from);
        const half = axis.length() * 0.5;
        const q = new T.Quaternion().setFromUnitVectors(up, axis.normalize().negate());
        part(this.limbs, from.clone().lerp(to, 0.5), r * h, 2 * half + 0.47 * r * h, r * h, q);
        if (r > 0.018) oval(to, 0.74 * r, 0.75 * r, 0.74 * r);
      };
      const width = 0.116 + 0.012 * sin(phase) + (style === 'hood' ? 0.012 : 0);
      const hem = style === 'coat' || style === 'ponytail' ? 0.131 : style === 'bob' ? 0.085 : 0;
      part(this.coats, local(0, -hem * 0.84, 0), h * width, h * (1 + hem), h * (0.083 + hem * 0.11), torso);
      oval(local(0, 0.433, 0), 0.108, 0.081, 0.082);
      oval(neck, 0.036, 0.059, 0.039);
      const headScale = child ? 1.14 : 1;
      oval(skull(0, 0.076, -0.008), 0.053 * headScale, 0.075 * headScale, 0.064 * headScale, head);
      oval(skull(0, 0.068, -0.069 * headScale), 0.013, 0.015, 0.013, head);
      oval(skull(0, 0.104, 0.007), 0.058 * headScale, 0.056 * headScale, 0.068 * headScale, head);
      if (style === 'brim' || style === 'cap') {
        const brim = style === 'brim';
        oval(skull(0, 0.123, brim ? 0 : -0.041), brim ? 0.123 : 0.064, 0.009, 0.106, head);
        oval(skull(0, 0.139, 0.002), 0.061, 0.035, 0.064, head);
      }
      if (style === 'bun' || style === 'bob' || style === 'ponytail') {
        oval(skull(0, 0.055, 0.039), 0.064, 0.09, 0.055, head);
        if (style === 'bun') oval(skull(0, 0.153, 0.048), 0.038, 0.033, 0.036, head);
        if (style === 'ponytail')
          limb(skull(0, 0.1, 0.065), skull(0.012 * sin(t * 3), -0.024, 0.122 + 0.02 * stride), 0.026);
      }
      if (style === 'pack') {
        oval(local(0, 0.621, 0.097), 0.105, 0.157, 0.068);
        oval(local(0, 0.571, 0.149), 0.084, 0.08, 0.029);
      }
      if (i === 4) {
        // A child riding on a parent's shoulders.
        const kid = local(0, 1.021, 0.096);
        oval(kid, 0.075, 0.112, 0.066);
        oval(local(0.01, 1.162, 0.078), 0.052, 0.063, 0.056, head);
        oval(local(0.01, 1.196, 0.088), 0.056, 0.042, 0.063, head);
        for (const side of [-1, 1]) {
          limb(local(side * 0.06, 0.954, 0.071), local(side * 0.094, 0.91, -0.054), 0.031);
          limb(local(side * 0.094, 0.91, -0.054), local(side * 0.114, 0.793, -0.095), 0.026);
          limb(local(side * 0.068, 1.08, 0.073), local(side * 0.063, 0.965, -0.032), 0.023);
        }
      }
      if (style === 'hood') oval(local(0, 0.809, 0.048), 0.094, 0.055, 0.078);
      const trigger =
        role === 'photo' ? smoothstep(sin(t * 0.44), -0.22, 0.45) : smoothstep(sin(t * 0.83), 0.31, 0.86);
      const response = i === 5 && meal ? smoothstep(meal.age, 1.75, 3.14) : 1;
      const action = Math.max(trigger, turnToFood * response);
      const lift = (this.pointing[i]! += (action - this.pointing[i]!) * (1 - Math.exp(-dt * 4)));
      const camera = local(0, 0.59 + 0.365 * lift, -0.18 - 0.078 * lift);
      if (role === 'photo') {
        part(this.phones, camera, 0.155, 0.081, 0.013, torso);
      }
      for (const side of [-1, 1]) {
        const thigh = hip.clone().add(new V(side * 0.058, 0, 0).multiplyScalar(h).applyQuaternion(torso));
        const knee = origin
          .clone()
          .add(
            new V(side * 0.064, 0.267, -side * stride * 0.091)
              .multiplyScalar(h)
              .applyQuaternion(new T.Quaternion().setFromAxisAngle(up, -yaw)),
          );
        const foot = origin
          .clone()
          .add(
            new V(side * 0.071, 0.031 + Math.max(0, -side * stride) * 0.04, -side * stride * 0.186)
              .multiplyScalar(h)
              .applyQuaternion(new T.Quaternion().setFromAxisAngle(up, -yaw)),
          );
        limb(thigh, knee, 0.056);
        limb(knee, foot, 0.042);
        const shoulder = local(side * (width - 0.012), 0.767, 0);
        let elbow = local(side * (width + 0.023), 0.593, 0.025 + side * stride * 0.074);
        let hand = local(side * (width + 0.013), 0.438, -0.049 + side * stride * 0.169);
        if (i === 4) {
          elbow = local(side * 0.165, 0.622, -0.092);
          hand = local(side * 0.114, 0.801, -0.113);
        } else if (role === 'photo') {
          hand = camera.clone().add(new V(side * 0.045 * h, 0, 0).applyQuaternion(torso));
          // Two equal arm segments meet at an elbow below the sightline.
          const reach = hand.clone().sub(shoulder);
          const bend = new V(side * 0.47, -1, 0.23)
            .applyQuaternion(torso)
            .projectOnPlane(reach.clone().normalize())
            .normalize();
          elbow = shoulder
            .clone()
            .lerp(hand, 0.5)
            .addScaledVector(bend, Math.sqrt(Math.max(0, (h * 0.185) ** 2 - reach.lengthSq() * 0.25)));
        } else if (role === 'point' && side === Math.sign(base)) {
          const aim = focus.clone().sub(shoulder).normalize();
          aim.x += side * 0.24;
          aim.normalize();
          const down = new V(side * 0.16, -0.96, -0.18).applyQuaternion(torso);
          const reach = down.lerp(aim, lift).normalize();
          elbow = shoulder.clone().addScaledVector(reach, 0.157 * h);
          hand = elbow.clone().addScaledVector(reach.clone().lerp(aim, 0.33).normalize(), 0.172 * h);
          if (lift > 0.52) limb(hand, hand.clone().addScaledVector(aim, h * 0.066 * lift), 0.008);
        } else if (!walk) {
          hand.lerp(local(0.069 * side, 0.59, -0.116), 0.5 + 0.47 * sin(0.55 * t + side));
        }
        limb(shoulder, elbow, 0.041);
        limb(elbow, hand, 0.031);
        oval(hand, 0.023, 0.034, 0.021);
      }
    });
    for (const mesh of this.parts) mesh.instanceMatrix.needsUpdate = true;
  }
}
