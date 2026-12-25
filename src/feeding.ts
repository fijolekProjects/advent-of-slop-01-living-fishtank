import * as T from 'three';
import type { Giant } from './swim';
import { feeding } from './water';

const { smoothstep, lerp, clamp } = T.MathUtils;
const { sin, cos, atan2 } = Math;
const cycle = 2.85;
const duration = cycle * 3;
const angleMix = (a: number, b: number, t: number) => a + t * atan2(sin(b - a), cos(b - a));

// A single cloud. Each seed follows a streamline from the surface to
// the lips, or escapes as a bubble on the outward gill pulse.
function particles() {
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 2700 * 3 }, () => Math.random()),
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
  uniform float seconds,flow,jaw,vent,strength,pixelScale;
  uniform vec3 lips;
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
    float u=1.-fract(seed.y+flow*(.83+.34*seed.x));
    float r=sqrt(seed.z)*(.12+.62*u);
    float phi=a+u*2.+seconds*.87;
    p+=vec3(-1.95*u*(1.15-.15*u)+r*.52*cos(phi),.04+.29*sin(3.14*u)-.57*u*u+r*.63*sin(phi),r*cos(phi)+.23*sin(id));
    p.y-=.32*jaw*(1.-smoothstep(.0,.35,u));
    p.y=min(p.y,lips.y+.33+.04*sin(id));
    angle=.58*sin(phi)+.25*cos(id);
    size=.025+.054*fract(id*7.);
    float alpha=smoothstep(.0,.105,u)*(1.-smoothstep(.64,1.,u));
    color=vec4(mix(vec3(.51,.49,.48),vec3(1.,.89,.75),seed.x),alpha*(.54+.43*sin(id*3.)));
   }else{
    float u=fract(seed.y+seconds*(.31+.15*seed.x));
    float gill=step(.88,seed.z);
    float h=mix(.63,2.38,gill);
    float r=.56+.57*u+.11*cos(id);
    p+=vec3(r*cos(a)+.58*gill+.12*sin(12.*u+a),.31-h*(1.-u),r*sin(a)+gill*.65);
    angle=a;
    size=.022+.045*fract(id*3.);
    color=vec4(.8,.95,1.,sin(3.14159*u)*mix(.16+.48*jaw,.1+.48*vent,gill));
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
      feeding.flow.value = 0;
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
    const beat = t + 0.38 >= duration ? 0 : Math.max(0, t + 0.38) % cycle;
    const strength = smoothstep(t, -1.55, 0) * (1 - smoothstep(t, duration - 0.45, duration + 1.1));
    const jaw = strength * smoothstep(beat, 0, 0.92) * (1 - smoothstep(beat, 1.31, 1.94));
    const vent = strength * smoothstep(beat, 1.35, 1.95) * (1 - smoothstep(beat, 2, 2.83));
    feeding.jaw.value = jaw;
    feeding.vent.value = vent;
    feeding.upright.value = pitch;
    feeding.strength.value = strength;
    feeding.seconds.value = t;
    feeding.pixelScale.value = height * camera.projectionMatrix.elements[5]! * 0.5;
    feeding.flow.value += dt * (0.045 + 0.64 * jaw * jaw);
    this.cloud.visible = strength > 0;
    this.focus.age = Math.max(0, t + 1.45);
    // Join the outbound arc while the return weight is zero. Its
    // position and derivatives take over gradually as the shark dives.
    if (t <= duration) this.shark.angle = 0.05;
    const depth = -1.05;
    const halfHeight = (26 - depth) / camera.projectionMatrix.elements[5]!;
    const scale = halfHeight * 0.127;
    const lean = clamp(camera.aspect * 0.19, 0.195, 0.34) + 0.024 * sin(1.63 * t);
    const top = 2.4 + halfHeight * 1.168;
    this.target.set(
      0.09 * sin(t),
      top - 5.85 * scale * cos(lean) + 0.067 * jaw - 0.065 * vent,
      depth + 0.13 * cos(t),
    );
    // Unwrap both bearings before interpolation to avoid a spin at ±pi.
    const bearing = atan2(-1 - this.from.z, this.from.x);
    const approachYaw = angleMix(this.startYaw, bearing, smoothstep(this.approach, 5.6, 8.7));
    const yaw = lerp(this.startYaw, approachYaw, smoothstep(this.age, 0, this.approach * 0.53));
    const facing = lerp(yaw, angleMix(approachYaw, 0.12, 1) + 0.065 * sin(t * 0.99), climb);
    const tilt = lerp(this.startPitch, lean - Math.PI / 2, climb) + 0.13 * sin(Math.PI * leave);
    const roll = lerp(this.startRoll, 0.072 + 0.064 * sin(t * 1.33), climb);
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
