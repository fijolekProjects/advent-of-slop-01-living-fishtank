import * as T from 'three';
import type { Giant, Meal } from './swim';
import { time } from './water';

export type Drawing = { id: string; name: string; png: string; hidden: boolean };
const V = T.Vector3;
const { sin, cos, exp, PI } = Math;
const { clamp } = T.MathUtils;
const delta = new V(),
  target = new V(),
  avoid = new V();
const base = new T.PlaneGeometry(1, 1, 44, 12);

// The ink stays attached to the skin. A wave travels from the rigid
// head toward the tail, with a second smaller ripple along the fins.
const vertexShader = `
uniform float phase;
uniform vec2 size;
varying vec2 vUv;
varying vec3 point;
void main(){
 vUv=uv;
 float u=uv.x;
 float a=phase-5.8*u;
 vec3 p=vec3(position.xy*size,0.);
 float bend=u*u*(.13*sin(a)+.045*sin(a*.56));
 p.z+=size.x*bend;
 p.y+=size.y*(.032*sin(a)*u+.028*sin(2.*a)*u*u*position.y);
 p.x-=size.x*.028*u*u*cos(a)*cos(a);
 point=(modelMatrix*vec4(p,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`;
const fragmentShader = `
uniform sampler2D ink;
uniform float time;
varying vec2 vUv;
varying vec3 point;
void main(){
 vec4 c=texture2D(ink,vUv);
 if(c.a<.04)discard;
 float wave=sin(5.*point.x+time+sin(point.y*7.))+cos(7.*point.y+.7*time);
 float light=.82+.25*vUv.y+.11*exp(-5.*wave*wave);
 vec3 body=c.rgb*vec3(.93,.99,1.)*light;
 float fog=.028+.20*smoothstep(.5,8.,3.-point.z);
 gl_FragColor=vec4(mix(body,vec3(.012,.29,.52),fog),c.a);
 #include <colorspace_fragment>
}`;

class Pet {
  mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  velocity = new V();
  nose = new V();
  seed = Math.random() * 2 * PI;
  phase = 0;
  yaw = 0;
  heading = 0;
  age = 0;
  length: number;
  constructor(
    readonly data: Drawing,
    image: HTMLImageElement,
    index: number,
    fresh: boolean,
  ) {
    const ink = new T.Texture(image);
    ink.colorSpace = T.SRGBColorSpace;
    ink.needsUpdate = true;
    const ratio = image.naturalWidth / image.naturalHeight;
    this.length = Math.min(2.36, 1.55 * ratio);
    const size = new T.Vector2(this.length, this.length / ratio);
    this.mesh = new T.Mesh(
      base,
      new T.ShaderMaterial({
        uniforms: { ink: { value: ink }, time, size: { value: size }, phase: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        vertexShader,
        fragmentShader,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = !data.hidden;
    this.mesh.position.set(
      fresh ? 0 : sin(index * 2.37) * Math.min(7, (innerWidth / innerHeight) * 3.5),
      fresh ? 6.75 : 3.1 + ((index * 2.45) % 5),
      fresh ? 3.6 : 2 + sin(this.seed),
    );
    this.age = fresh ? 0 : 4;
    this.velocity.set(-0.93, 0.12, 0);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.material.uniforms.ink!.value.dispose();
    this.mesh.material.dispose();
  }
  update(dt: number, meal: Meal | undefined, aspect: number, giants: Giant[], pets: Map<string, Pet>) {
    this.age += dt;
    const pos = this.mesh.position;
    const width = Math.min(9.6, 4.86 * aspect);
    const scale = clamp(aspect * 0.91, 0.61, 1);
    const half = this.length * scale * 0.43;
    const span = Math.max(0.56, width - half);
    const a = (this.age * (0.95 + 0.19 * sin(this.seed))) / Math.max(span, 2.1) + this.seed;
    const hungry = meal && meal.age < 9.5;
    if (hungry) {
      const ang = this.seed + time.value * 1.25;
      const r = 0.38 + half + 0.21 * cos(this.seed * 3);
      target
        .copy(meal.point)
        .add(delta.set(cos(ang) * r, sin(ang) * r * 0.58, 0.56 + 0.52 * sin(ang * 0.75)));
    } else {
      target.set(
        span * sin(a),
        5.24 + 2.35 * sin(1.7 * a + this.seed) + 0.39 * sin(this.age * 0.88),
        1.85 + 1.23 * cos(a * 1.73),
      );
      if (this.age < 2.8)
        target.lerp(delta.set(-span * 0.7, 6.42, 3.23), 1 - T.MathUtils.smoothstep(this.age, 1.25, 2.8));
    }
    target.x = clamp(target.x, -span, span);
    target.y = clamp(target.y, 2.2, 8.35);
    target
      .sub(pos)
      .multiplyScalar(hungry ? 3.8 : 1.04)
      .clampLength(0, hungry ? 3.85 : 1.2 + 0.22 * cos(this.seed));
    avoid.setScalar(0);
    for (const other of pets.values()) {
      if (other === this || !other.mesh.visible) continue;
      delta.subVectors(pos, other.mesh.position);
      const gap = (hungry ? 0.86 : 1.63) * scale - delta.length();
      if (gap > 0) avoid.add(delta.setLength(gap * 2.1));
    }
    for (const giant of giants) {
      const g = giant.body.group;
      delta.subVectors(pos, g.position).applyQuaternion(giant.inverse);
      if (giant.id) delta.z -= clamp(delta.z, -1.7, 1.7) * g.scale.x;
      else delta.x -= clamp(delta.x, -4.8 * g.scale.x, 4.8 * g.scale.x);
      const gap = (giant.id ? 1.26 : 2.17) * g.scale.x - delta.length();
      if (gap > 0) avoid.add(delta.applyQuaternion(g.quaternion).setLength(gap * 2.6));
    }
    target.add(avoid);
    this.velocity.lerp(target, 1 - exp(-dt * (hungry ? 3.7 : 1.74)));
    pos.addScaledVector(this.velocity, dt);
    pos.z = clamp(pos.z, 0.16, 3.88);
    const v = this.velocity;
    // Turn through depth on reversals and keep the drawing readable on long glides.
    if (Math.abs(v.x) > 0.055) this.heading = v.x > 0 ? PI : 0;
    const heading = this.heading;
    const turn = heading + clamp(v.z * 0.28, -0.43, 0.43) * cos(heading) - this.yaw;
    this.yaw += clamp(Math.atan2(sin(turn), cos(turn)), -dt * 4.8, dt * 4.8);
    const pitch = clamp(-v.y * 0.39, -0.57, 0.57);
    this.mesh.rotation.set(0.085 * sin(this.phase * 0.5), this.yaw, pitch, 'YZX');
    this.phase += dt * (3.25 + 1.44 * v.length());
    this.mesh.material.uniforms.phase!.value = this.phase;
    const grow = scale * (0.15 + 0.85 * T.MathUtils.smoothstep(this.age, 0, 0.68));
    this.mesh.scale.setScalar(grow);
    this.nose.set(-half, 0, 0).applyQuaternion(this.mesh.quaternion).add(pos);
  }
}

export class Creations {
  private pets = new Map<string, Pet>();
  constructor(private scene: T.Scene) {}
  add(data: Drawing, image: HTMLImageElement, fresh: boolean) {
    const pet = new Pet(data, image, this.pets.size, fresh);
    this.pets.set(data.id, pet);
    this.scene.add(pet.mesh);
  }
  remove(id: string) {
    this.pets.get(id)?.dispose();
    this.pets.delete(id);
  }
  toggle(data: Drawing) {
    const pet = this.pets.get(data.id);
    if (!pet) return;
    pet.mesh.visible = !data.hidden;
    if (!data.hidden) {
      pet.mesh.position.set(0, 6.75, 3.5);
      pet.age = 0;
    }
  }
  update(dt: number, meal: Meal | undefined, aspect: number, giants: Giant[]) {
    for (const pet of this.pets.values())
      if (pet.mesh.visible) pet.update(dt, meal, aspect, giants, this.pets);
  }
  eats(p: T.Vector3) {
    for (const pet of this.pets.values())
      if (pet.mesh.visible && pet.nose.distanceToSquared(p) < 0.29) return true;
    return false;
  }
}
