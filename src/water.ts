import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const time = { value: 0 };
const crop = { value: new T.Vector2() };
const screen = { value: new T.Vector2() };
const plate = { value: new T.TextureLoader().load('./kuroshio.webp') };
plate.value.colorSpace = T.SRGBColorSpace;
const common = { time, crop, screen, plate };

export function setView(w: number, h: number) {
  screen.value.set(w, h);
  crop.value.set(Math.min(1, w / h / 2), Math.min(1, (2 * h) / w));
}

const water = `
uniform float time;
uniform sampler2D plate;
uniform vec2 crop, screen;
vec2 coord(){return (gl_FragCoord.xy/screen-.5)*crop+.5;}
float dust(vec2 uv) {return fract(sin(dot(uv,vec2(12.9898,78.233)))*43758.5453)-.5;}
`;

export const backdrop = new T.Mesh(
  new T.PlaneGeometry(2, 2),
  new T.ShaderMaterial({
    uniforms: common,
    depthWrite: false,
    depthTest: false,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader:
      water +
      `
  void main(){
    vec2 p=coord();
    float t=time*.36;
    float wave=sin(p.x*71.+t*2.+3.*sin(p.y*81.-t))+cos(p.y*207.+p.x*105.+t*3.);
    vec2 uv=p;
    uv.y+=wave*.0016*smoothstep(.72,.93,p.y)*(1.-smoothstep(.91,.935,p.y));
    vec3 col=texture2D(plate,uv).rgb;
    float a=uv.x*30.-uv.y*5.;
    col*=1.+(.05*sin(a+t)+.035*sin(a*2.7-t*.7)+.035*wave*smoothstep(.77,1.,p.y))*smoothstep(.18,.87,p.y);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`,
  }),
);
backdrop.frustumCulled = false;
backdrop.renderOrder = -100;

// All three meshes face local -X. A travelling wave grows from the spine
// to the tail. Banking and pitching are applied by the parent transform.
const vertexShader = `
uniform float time,phase,turn;
varying vec3 world,n;
varying vec2 tex;
void main(){
  vec3 p=position;
  vec3 normalLocal=normal;
  tex=uv;
  #ifdef SHARK
    float u=clamp(.5+p.x/11.7,0.,1.);
    float a=phase-6.1*u;
    float s=.09+1.14*u*u*u;
    float dz=s*sin(a)+turn*p.x*p.x*.5;
    float slope=(3.42*u*u*sin(a)-6.1*s*cos(a))/11.7+turn*p.x;
    p.x-=slope*p.z*.82;
    p.z+=dz;
    p.y+=.075*sin(phase*.54-u*4.)+.08*max(0.,abs(p.z)-1.2)*sin(phase*.56);
    normalLocal.x-=normalLocal.z*slope;
  #endif
  #ifdef MANTA
    float span=abs(p.z);
    float a=phase-.64*span-.68*p.x;
    float amp=.29*span*span;
    float beat=sin(a);
    p.y+=amp*beat+.10*span+.11*max(0.,p.x-.45)*sin(phase-3.*p.x);
    normalLocal.z-=normalLocal.y*sign(p.z)*(.80*span*beat-.74*amp*cos(a)+.10);
    p.z*=1.-.088*span*beat*beat;
    p.z+=.08*smoothstep(.5,1.6,p.x)*cos(phase-3.*p.x);
  #endif
  #ifdef SARDINE
    float f=float(gl_InstanceID);
    float u=p.x+.5;
    p.z+=.15*u*u*sin(time*(9.+mod(f,5.))+f*27.-5.*u);
    p=(instanceMatrix*vec4(p,1.)).xyz;
    normalLocal=mat3(instanceMatrix)*normalLocal;
  #endif
  n=normalize(mat3(modelMatrix)*normalLocal);
  world=(modelMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;

const fragmentShader =
  water +
  `
uniform sampler2D skin;
uniform vec3 tint;
varying vec2 tex;
varying vec3 world,n;
void main(){
  vec2 uv=coord();
  vec3 bg=texture2D(plate,uv).rgb;
  if(uv.y>.932 || (uv.y<.205 && bg.b<.017)) discard;
  vec3 pigment=tint;
  #ifdef PAINT
    pigment*=texture2D(skin,tex).rgb;
  #endif
  vec3 N=normalize(n);
  vec3 eye=normalize(cameraPosition-world);
  float up=max(0.,dot(N,normalize(vec3(-.32,1.,.28))));
  vec2 p=world.xz*2.8+world.y*.9;
  float t=time*.43;
  float a=sin(p.x+t+sin(2.1*p.y+t))+cos(1.7*p.y-t+cos(p.x+t*.45));
  float caustic=.35*exp(-5.*a*a)*up;
  float rim=pow(max(0.,1.-abs(dot(N,eye))),3.);
  vec3 col=pigment*(.32+up*.96+caustic)*vec3(.155,.79,1.07)+vec3(.001,.006,.014);
  col+=rim*(.022+.53*up)*vec3(.19,.62,.97);
  #ifdef SARDINE
    col+=vec3(.55,.8,1.)*(.017+pow(max(0.,dot(reflect(-eye,N),normalize(vec3(.12,.75,.65)))),9.)*.58);
  #endif
  col+=vec3(.008,.113,.19)*pow(up,3.)*(.6+.32*sin(world.x*.97+t));
  #ifdef SHARK
    col+=.052*up*vec3(.15,.83,1.)*smoothstep(.2,.8,pigment.b);
  #endif
  float dist=max(.0,1.2-world.z);
  vec3 haze=vec3(.002,.111,.252)*(.47+.11*world.y)+bg*.29;
  col=mix(col,haze,1.-exp(-dist*vec3(.17,.064,.066)));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=dust(gl_FragCoord.xy)*.017;
}`;

const loader = new GLTFLoader();
export async function animal(kind: 'shark' | 'manta' | 'sardine') {
  const group = (await loader.loadAsync('./' + kind + '.glb')).scene;
  const pose = { phase: { value: 0 }, turn: { value: 0 } };
  const pieces: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[] = [];
  group.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const mat = o.material as T.MeshStandardMaterial;
    const shader = new T.ShaderMaterial({
      defines: { [kind.toUpperCase()]: 1, ...(mat.map ? { PAINT: 1 } : {}) },
      uniforms: { ...common, ...pose, skin: { value: mat.map }, tint: { value: mat.color } },
      vertexShader,
      fragmentShader,
      side: T.DoubleSide,
    });
    o.material = shader;
    o.frustumCulled = false;
    pieces.push(o);
  });
  return { group, pose, pieces };
}

// A single draw call for suspended plankton at several depths.
const plankton = new T.BufferGeometry();
const seeds = Array.from({ length: 1450 }, () => [
  Math.random() * 34 - 17,
  Math.random() * 9 + 0.7,
  Math.random() * 17 - 12,
]).flat();
plankton.setAttribute('position', new T.Float32BufferAttribute(seeds, 3));
export const motes = new T.Points(
  plankton,
  new T.ShaderMaterial({
    uniforms: common,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
    uniform float time;
    uniform vec2 screen;
    varying float fade;
    void main(){
      vec3 p=position;
      p.x+=sin(time*.19+p.y)*.45;
      p.y+=cos(time*.24+p.x)*.18;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=(.8+fract(p.z*432.)*2.)*screen.y/960.;
      fade=.08+.21*fract(p.x*.2+p.z);
    }`,
    fragmentShader:
      water +
      `
    varying float fade;
    void main(){
      vec2 uv=coord();
      float a=smoothstep(.22,.32,uv.y)*(1.-smoothstep(.84,.93,uv.y));
      gl_FragColor=vec4(.55,.9,1.,fade*a*(1.-smoothstep(.07,.5,length(gl_PointCoord-.5))));
    }`,
  }),
);
