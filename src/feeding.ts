import * as T from 'three';
import type { Giant } from './swim';
import { feeding } from './water';

const { smoothstep, lerp, clamp } = T.MathUtils;
const { sin, cos, atan2 } = Math;
const duration = 8.65;
// Start time, length of the intake, and maximum gape.
const gulps = [
  [-0.42, 1.94, 1],
  [2.28, 1.59, 0.84],
  [5.49, 2.14, 0.97],
] as const;
const angleMix = (a: number, b: number, t: number) => a + t * atan2(sin(b - a), cos(b - a));

// A single cloud. Each seed follows a streamline from the surface to
// the lips, or escapes as a bubble on the outward gill pulse.
function particles() {
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 3850 * 3 }, () => Math.random()),
      3,
    ),
  );
  const cloud = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: feeding,
      transparent: true,
      depthWrite: false,
      vertexShader: `
  uniform float seconds,jaw,vent,strength,pixelScale;
  uniform vec3 lips,portion;
  varying vec4 color;
  varying float angle,bubble;
  void main(){
   vec3 seed=position;
   float a=seed.x*6.283185;
   float id=seed.y*532.;
   bubble=step(.73,seed.z);
   vec3 p=lips;
   float size;
   if(bubble<.5){
    // Three finite portions drift in. The nearest flecks enter first.
    float batch=floor(seed.y*3.);
    float delay=fract(seed.y*3.);
    float age=portion[int(batch)];
    float pull=smoothstep(.16+.27*delay,.58+.28*delay,age);
    float phi=a+.69*seconds+batch*4.+pull*1.7;
    float r=sqrt(seed.z)*(.78+.63*delay);
    vec3 drift=vec3(-.32-2.21*delay+r*cos(phi),-.45+.19*sin(phi*2.)+.91*r*sin(phi),r*cos(phi)+.35*sin(id));
    drift.x+=.22*sin(seconds*1.7+id)+.17*batch;
    drift.y+=.21*sin(4.*delay+batch+seconds*.74);
    drift.y=.28-abs(.28-drift.y)+.07*sin(id);
    vec3 throat=vec3(.03,-.39,.31+.24*sin(a));
    // Incoming krill drift independently until caught by the inflow.
    drift.x+=.6*(1.-age)*cos(batch*2.)-.22*seconds*.14;
    drift.y+=.32*(.35-age);
    drift.x-=.62*(lips.x+1.4);
    vec3 stream=mix(drift,throat,pull);
    stream.y+=.22*sin(pull*3.14159);
    p+=stream;
    angle=.58*sin(phi)+.25*cos(id);
    size=.025+.052*fract(id*7.);
    float appear=smoothstep(-.55,.18,age+.19*cos(id));
    float alpha=appear*(1.-smoothstep(.85,1.,pull));
    color=vec4(mix(vec3(.44,.55,.61),vec3(.99,.88,.72),seed.x),alpha*(.5+.32*sin(id*3.)));
   }else{
    float u=fract(seed.y+seconds*(.31+.15*seed.x));
    float gill=step(.88,seed.z);
    float h=mix(.63,2.38,gill);
    float r=.56+.57*u+.11*cos(id);
    p+=vec3(r*cos(a)+.58*gill+.12*sin(12.*u+a),.31-h*(1.-u),r*sin(a)+gill*(.65+.54*vent));
    angle=a;
    size=.022+.045*fract(id*3.);
    color=vec4(.8,.95,1.,sin(3.14159*u)*mix(.05+.23*jaw,.02+.45*vent,gill));
   }
   color.a*=strength;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   color.a*=1.-smoothstep(.831,.858,gl_Position.y/gl_Position.w);
   gl_PointSize=max(1.,size*pixelScale/gl_Position.w);
  }`,
      fragmentShader: `
  varying vec4 color;
  varying float angle,bubble;
  void main(){
    vec2 p=gl_PointCoord-.5;
    float d=length(p);
    if(bubble<.5) d=length(vec2(p.x,2.45*dot(p,vec2(sin(angle),cos(angle)))));
    gl_FragColor=vec4(color.rgb,color.a*(1.-smoothstep(.21,.5,d)));
  }`,
    }),
  );
  cloud.frustumCulled = false;
  cloud.visible = false;
  return cloud;
}

export class SurfaceFeed {
  private age = 0;
  private approach = 0;
  private from = new T.Vector3();
  private target = new T.Vector3();
  private startYaw = 0;
  private startPitch = 0;
  private startRoll = 0;
  private scale = 1;
  private bend = 0;
  private cloud = particles();
  private button = document.querySelector<HTMLButtonElement>('#feedShark')!;
  private label = this.button.querySelector('span')!;
  active = false;
  focus = { point: feeding.lips.value, age: 0 };
  constructor(
    scene: T.Scene,
    private shark: Giant,
  ) {
    scene.add(this.cloud);
    this.button.onclick = () => {
      if (this.active) return;
      const { group, pose } = shark.body;
      this.active = true;
      this.button.disabled = true;
      this.label.textContent = 'Feeding…';
      this.age = 0;

      this.from.copy(group.position);
      this.startYaw = group.rotation.y;
      this.startPitch = group.rotation.z;
      this.startRoll = group.rotation.x;
      this.scale = group.scale.x;
      this.bend = pose.turn.value;
      this.approach = 4.8 + 0.41 * Math.hypot(this.from.x, this.from.z + 1);
      document.querySelector('#hint')?.classList.remove('visible');
    };
  }
  update(dt: number, camera: T.PerspectiveCamera, height: number) {
    if (!this.active) return;
    const { group, pose } = this.shark.body;
    this.age += dt;
    const t = this.age - this.approach;
    const arrive = smoothstep(this.age, 0, this.approach);
    const leave = smoothstep(t, duration, duration + 6.6);
    const climb = smoothstep(t, -4.8, 0);
    const pitch = climb * (1 - smoothstep(t, duration, duration + 5.9));
    const strength = smoothstep(t, -1.55, 0) * (1 - smoothstep(t, duration - 0.45, duration + 1.1));
    let jaw = 0,
      vent = 0,
      swallow = 0;
    for (const [i, [start, length, gape]] of gulps.entries()) {
      const u = (t - start) / length;
      jaw += gape * smoothstep(u, 0, 0.43) * (1 - smoothstep(u, 0.56, 1.16));
      vent += smoothstep(u, 0.82, 1.12) * (1 - smoothstep(u, 1.12, 1.49));
      feeding.portion.value.setComponent(i, u);
      swallow += gape * smoothstep(u, 0.36, 0.83) * (1 - smoothstep(u, 0.89, 1.35));
    }
    feeding.flex.value = sin(Math.PI * climb) * 0.91 - sin(Math.PI * leave) * 1.02;
    feeding.jaw.value = jaw;
    feeding.vent.value = vent;
    feeding.upright.value = pitch;
    feeding.strength.value = strength;
    feeding.seconds.value = t;
    feeding.pixelScale.value = height * camera.projectionMatrix.elements[5]! * 0.5;
    feeding.swallow.value = swallow;
    this.cloud.visible = strength > 0;
    this.focus.age = Math.max(0, t + 1.45);
    // Join the outbound arc while the return weight is zero. Its
    // position and derivatives take over gradually as the shark dives.
    if (t <= duration) this.shark.angle = 0.05;
    const depth = -1.05;
    const halfHeight = (26 - depth) / camera.projectionMatrix.elements[5]!;
    const scale = halfHeight * 0.121;
    const sway = 0.069 * sin(1.38 * t - 0.6) + 0.038 * sin(0.71 * t + 0.4);
    const room = clamp(camera.aspect, 0.45, 1);
    const lean = clamp(camera.aspect * 0.19, 0.195, 0.34) + room * sway;
    const top = 2.4 + halfHeight * 1.168;
    this.target.set(
      room * (0.32 * sin(t * 0.91) + sway * 3.5 - 0.17 * jaw),
      top - 5.85 * scale * cos(lean) + 0.14 * jaw - 0.21 * vent,
      depth + 0.48 * cos(t * 0.85) - 0.18 * vent,
    );
    // Unwrap both bearings before interpolation to avoid a spin at ±pi.
    const bearing = atan2(-1 - this.from.z, this.from.x);
    const approachYaw = angleMix(this.startYaw, bearing, smoothstep(this.approach, 5.6, 8.7));
    const yaw = lerp(this.startYaw, approachYaw, smoothstep(this.age, 0, this.approach * 0.53));
    const facing = lerp(yaw, angleMix(approachYaw, 0.12, 1) + 0.22 * sin(t * 1.13), climb);
    const tilt = lerp(this.startPitch, lean - Math.PI / 2, climb) + 0.13 * sin(Math.PI * leave);
    const roll = lerp(this.startRoll, 0.017 + 0.16 * sin(t * 1.33 + 0.5) + 0.069 * vent, climb);
    const out = group.rotation;
    group.rotation.set(
      angleMix(roll, out.x, leave),
      angleMix(facing, out.y, leave),
      lerp(tilt, out.z, leave),
      'YZX',
    );
    this.exit.copy(group.position);
    group.position.lerpVectors(this.from, this.target, arrive).lerp(this.exit, leave);
    group.scale.setScalar(lerp(lerp(this.scale, scale, arrive), group.scale.x, leave));
    pose.turn.value = lerp(lerp(this.bend, 0.009 * sin(t), arrive), pose.turn.value, leave);
    this.shark.inverse.copy(group.quaternion).invert();
    feeding.lips.value
      .set(-5.84, -0.13, 0)
      .multiplyScalar(group.scale.x)
      .applyQuaternion(group.quaternion)
      .add(group.position);
    feeding.ripple.value.copy(feeding.lips.value).project(camera);
    if (leave === 1) {
      this.button.disabled = false;
      this.label.textContent = 'Feed shark';
      this.active = false;
    }
  }
  private exit = new T.Vector3();
}
