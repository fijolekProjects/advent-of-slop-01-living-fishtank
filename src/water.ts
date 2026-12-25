import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const time = { value: 0 };
const crop = { value: new T.Vector2() };
const screen = { value: new T.Vector2() };
const plate = { value: new T.TextureLoader().load('./gallery.webp') };
plate.value.colorSpace = T.SRGBColorSpace;
// Tiled noise, with the next Z slice in the second channel.
const bytes = new Uint8Array(256 * 256 * 2);
for (let i = 0; i < 65536; i++) bytes[2 * i] = Math.random() * 256;
for (let i = 0; i < 65536; i++) bytes[2 * i + 1] = bytes[2 * ((i + 17 * 256 + 37) % 65536)]!;
const grain = new T.DataTexture(bytes, 256, 256, T.RGFormat);
grain.magFilter = grain.minFilter = T.LinearFilter;
grain.wrapS = grain.wrapT = T.RepeatWrapping;
grain.needsUpdate = true;
export const feeding = {
  jaw: { value: 0 },
  vent: { value: 0 },
  upright: { value: 0 },
  flex: { value: 0 },
  strength: { value: 0 },
  seconds: { value: 0 },
  portion: { value: new T.Vector3() },
  swallow: { value: 0 },
  pixelScale: { value: 1 },
  lips: { value: new T.Vector3() },
  ripple: { value: new T.Vector3() },
};
const common = { ...feeding, time, crop, screen, plate, grain: { value: grain } };

export function setView(w: number, h: number) {
  screen.value.set(w, h);
  crop.value.set(Math.min(1, w / h / 2), Math.min(1, (2 * h) / w));
}

const water = `
uniform float time;
uniform sampler2D plate, grain;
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
  uniform vec3 ripple;
  uniform float seconds,strength,jaw;
  void main(){
    vec2 p=coord();
    float t=time*.36;
    float wave=sin(p.x*71.+t*2.+3.*sin(p.y*81.-t))+cos(p.y*207.+p.x*105.+t*3.);
    vec2 uv=p;
    uv.y+=wave*.0016*smoothstep(.72,.93,p.y)*(1.-smoothstep(.91,.935,p.y));
    vec2 offset=(gl_FragCoord.xy/screen-.5-.5*ripple.xy)*vec2(screen.x/screen.y,2.9);
    float radial=length(offset);
    float crest=strength*exp(-radial*9.)*smoothstep(.72,.86,p.y)*(1.-smoothstep(.90,.934,p.y));
    float ring=0.;
    if(crest>.003){
      vec2 chop=texture2D(grain,offset*.28+vec2(.02,-.008)*seconds).rg;
      float broken=radial*123.-seconds*5.+wave*3.1+chop.r*8.+sin(offset.x*138.+seconds*2.);
      ring=sin(broken)*(.14+.53*chop.g)+.24*sin(broken*1.63+offset.x*53.);
    }
    uv.y+=crest*ring*.005;
    vec2 eddy=offset*vec2(.4,.68)+vec2(.041,-.052)*seconds;
    float froth=texture2D(grain,eddy).r*texture2D(grain,eddy*2.7+seconds*.027).g;
    uv.x+=crest*(froth-.25)*.008;
    vec3 col=texture2D(plate,uv).rgb;
    col+=vec3(.39,.75,.9)*crest*(.13+jaw*.42)*(max(0.,ring)+2.4*smoothstep(.22,.74,froth));
    float a=uv.x*30.-uv.y*5.;
    col*=1.+(.05*sin(a+t)+.035*sin(a*2.7-t*.7)+.035*wave*smoothstep(.77,1.,p.y))*smoothstep(.18,.87,p.y);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=dust(gl_FragCoord.xy)*.024;
  }`,
  }),
);
backdrop.frustumCulled = false;
backdrop.renderOrder = -100;

// All three meshes face local -X. A travelling wave grows from the spine
// to the tail. Banking and pitching are applied by the parent transform.
const vertexShader = `
uniform float time,phase,turn,jaw,vent,upright,flex,swallow;
varying vec3 world,n,rest;
varying float variation;
varying vec2 tex;
void main(){
  vec3 p=position;
  vec3 normalLocal=normal;
  tex=uv;
  rest=position;
  variation=1.;
  #ifdef SHARK
    float u=clamp(.5+p.x/11.7,0.,1.);
    // The exported shark has separate upper and lower lip surfaces.
    // Taper the displacement behind the hinge so the eyes stay fixed.
    float hinge=1.-smoothstep(.009,.098,u);
    float lower=1.-smoothstep(-.16,.01,p.y);
    float opening=hinge*(jaw*.89-.47*upright);
    p.y+=opening*(.48*p.y-.36*lower+.11);
    // Round the lip and carry the gulp down the underside to the gills.
    float throat=exp(-pow(abs(u-.115)/.077,2.));
    float cheek=exp(-pow(abs(u-.045)/.035,2.));
    p.y-=lower*(.34*swallow*throat+.18*jaw*cheek);
    p.z*=1.+.14*swallow*throat;
    // Flatten the rounded front of the broad rostrum in profile.
    float muzzle=upright*(1.-smoothstep(.02,.112,u));
    p.x+=muzzle*(.09-.13*(p.x+5.85)+.07*abs(p.y)+.16*p.z*p.z);
    p.y+=muzzle*(.058*tanh(8.*(position.y+.09))-.015);
    // Keep the cheeks full as the jaws meet. Turn the head slightly
    // toward the gallery, so the mouth has visible depth on intake.
    p.y+=cheek*upright*(.13-.19*lower);
    p.x+=muzzle*(.13*abs(p.y)-.09*p.z*p.z);
    // Close the original model's open gape along a curved seam.
    float seal=muzzle*(1.-jaw);
    float seam=-.05+.078*p.z*p.z;
    float height=position.y+.053;
    float closed=seam+sign(height)*max(0.,abs(height)-.23)*1.6;
    p.y=mix(p.y,closed,seal);
    p.x=mix(p.x,-5.58+.91*p.y*p.y+.45*p.z*p.z+(p.x+5.85)*.43,seal);
    float face=upright*(.015+.345*jaw)*(1.-smoothstep(.06,.32,u));
    vec2 snout=vec2(p.x+4.4,p.z);
    p.xz=mat2(cos(face),-sin(face),sin(face),cos(face))*snout-vec2(4.4,0.);
    normalLocal.xz=mat2(cos(face),-sin(face),sin(face),cos(face))*normalLocal.xz;
    // Retract the lip as the lower jaw rotates back and down.
    float lip=lower*jaw*(1.-smoothstep(.0,.046,u));
    p.x+=.051*lip;
    p.y+=.145*lip-.12*jaw*lower*cheek;
    p.z*=1.+muzzle*.09;
    normalLocal.x+=lower*swallow*throat*(u-.115)*9.;
    p.z*=1.+.111*vent*smoothstep(.08,.15,u)*(1.-smoothstep(.23,.32,u));
    // Let the head steer first and carry the bend down the spine.
    float x=u*2.-1.;
    p.y+=flex*x*x;
    normalLocal.x-=normalLocal.y*flex*x*.342;
    float fin=max(0.,abs(p.z)-1.04);
    p.y+=upright*fin*(.25*sin(phase*1.16-1.4*fin)+.24*vent-.16*jaw);
    float twist=-upright*(.53*sin(3.55*u)+.27*sin(phase-4.1*u)*u);
    mat2 bank=mat2(cos(twist),-sin(twist),sin(twist),cos(twist));
    p.yz=bank*p.yz;
    normalLocal.yz=bank*normalLocal.yz;
    float a=phase-5.22*u;
    float s=.068+.84*u*u*u+.48*upright*u*u;
    // Bend along a circular spine, preserving body length through turns.
    float arc=turn*p.x;
    float dz=s*sin(a)+p.x*arc*(.5-arc*arc/24.);
    float slope=((2.52*u*u+.96*upright*u)*sin(a)-5.22*s*cos(a))/11.7+turn*p.x;
    p.x=p.x*(1.-arc*arc/6.+arc*arc*arc*arc/120.)-slope*p.z*.87;
    p.z*=cos(arc);
    p.z+=dz;
    p.y+=.075*sin(phase*.54-u*4.)+.08*max(0.,abs(p.z)-1.2)*sin(phase*.56);
    normalLocal.x-=normalLocal.z*slope;
    float sweep=phase-4.6*u;
    p.y+=upright*.79*u*u*u*sin(sweep);
    float tangent=upright*.79*u*u*(3.*sin(sweep)-4.6*u*cos(sweep))/11.7;
    p.x-=tangent*p.y;
    normalLocal.x-=normalLocal.y*tangent;
  #endif
  #ifdef MANTA
    float span=abs(p.z);
    // Phase lags at the trailing edge. Integrate the wing angle along
    // the span instead of pinching the tips toward the body.
    float wave=phase-.26*p.x;
    float lift=0.,reach=0.,angle=0.;
    for(int k=0;k<5;k++){
      float r=span*(float(k)+.5)/5.;
      angle=(.06+.54*sin(wave-.86*r))*sin(r*.94);
      lift+=sin(angle)*span*.2;
      reach+=cos(angle)*span*.2;
    }
    p.y+=lift+.095*max(0.,p.x-.45)*sin(phase-3.*p.x);
    float slope=sign(p.z)*angle;
    normalLocal.yz=mat2(cos(slope),-sin(slope),sin(slope),cos(slope))*normalLocal.yz;
    p.z=sign(p.z)*reach+.075*smoothstep(.5,1.6,p.x)*cos(phase-3.*p.x);
  #endif
  #ifdef SARDINE
    float f=float(gl_InstanceID);
    variation=.32+.91*fract(f*.61803399);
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
uniform float upright;
float noise3(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 st=i.xy+vec2(37.,17.)*i.z+f.xy;
  vec2 rg=texture2D(grain,(st+.5)/256.).rg;
  return mix(rg.x,rg.y,f.z)-.5;
}

uniform vec3 tint;
varying vec2 tex;
varying vec3 world,n,rest;
varying float variation;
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
  vec3 light=normalize(vec3(-.26,1.,.17));
  float up=max(0.,dot(N,light));
  float rim=pow(1.-clamp(abs(dot(N,eye)),0.,1.),3.);
  vec3 col;
  #ifdef SARDINE
    // A tilted shoal briefly flashes silver, then vanishes into the blue.
    float flash=pow(max(0.,dot(reflect(-eye,N),normalize(vec3(.12,.65,.82)))),9.);
    float glint=pow(.5+.5*sin(time*1.77+variation*133.+world.x*.84+world.y),12.);
    flash+=glint*.76*max(.35,N.z);
    col=(pigment*(.37+up*.84)+.015+flash*.79)*vec3(.18,.72,.95)*variation;
  #else
    float t=time*.36;
    float blotch=noise3(rest*8.)*.61+noise3(rest*21.)*.48+noise3(rest*58.)*.43;
    vec3 surface=world+vec3(t*.23,0.,t*.11);
    vec2 p=surface.xz*3.+surface.y*.78;
    float a=sin(p.x+t+sin(2.1*p.y+t))+cos(1.7*p.y-t+cos(p.x+t*.45))+noise3(surface*2.7)*.7;
    float caustic=exp(-6.*a*a)*(.11+up*.58);
    float shaft=.66+.25*sin(world.x*1.3+t+world.y*.31)+.17*noise3(surface*1.55);
    float high=pow(up,3.)*shaft;
    vec3 bounced=vec3(.052,.37,.45)*(.68+.32*abs(N.y));
    col=pigment*(bounced+vec3(.38,1.03,1.18)*(up*.8+high*.6+caustic));
    col+=vec3(.045,.38,.55)*(rim*(.04+up*.34)+high*.38);
    #ifdef SHARK
      col+=upright*vec3(.08,.34,.49)*pigment*(.45+.55*abs(N.z));
      col+=upright*vec3(.22,.48,.56)*smoothstep(.22,.53,pigment.b)*smoothstep(-.28,.13,rest.y);
      // Pale spots retain contrast in raking light on the flanks.
      col+=vec3(.16,.33,.31)*smoothstep(.085,.42,pigment.b)*smoothstep(-.4,.15,rest.y)*(.32+.68*up);
    #endif
    col=(col+vec3(.0006,.007,.012))*(1.+blotch*.65);
    #ifdef MANTA
      // Broad, blue floor bounce follows the changing angle of the wings.
      float ventral=smoothstep(-.2,.82,-N.y);
      float wash=.58+.23*sin(world.x*1.8+t*1.35)+.17*noise3(surface*1.65);
      vec3 blue=vec3(.082,.42,.66);
      col=col*vec3(.54,.91,1.13)/(1.+col*.94);
      col+=ventral*pigment*blue*(wash+.25*caustic)*(1.+blotch*.36);
      col+=ventral*vec3(.003,.019,.036)*rim+vec3(.001,.005,.012);
    #endif
    #ifndef PAINT
      col=mix(col,tint,.64);
    #endif
  #endif
  float dist=max(.0,1.65-world.z);
  float veil=1.-exp(-dist*.095);
  vec3 haze=mix(vec3(.002,.089,.215)*(.48+.113*world.y),bg,.62);
  #ifdef SARDINE
    veil=.21+.79*smoothstep(-.095,.92,veil);
  #endif
  #ifdef MANTA
    veil+=.045*(1.-veil);
  #endif
  #ifdef SHARK
    float inside=(1.-smoothstep(-5.3,-4.75,rest.x))*(1.-smoothstep(.59,.91,abs(rest.z)))*(1.-smoothstep(.15,.26,abs(rest.y+.07)));
    float rimShade=1.-smoothstep(-5.84,-5.24,rest.x);
    col*=1.-upright*max(.89*inside,.47*rimShade);
    // Filter the flank through the same blue light as the gallery plate.
    float wash=smoothstep(2.,10.,world.y);
    col+=upright*(1.-.86*inside)*(vec3(.001,.061,.126)+wash*vec3(.003,.051,.096));
    veil+=upright*.13*(1.-veil);
  #endif
  col=mix(col,haze,veil);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=dust(gl_FragCoord.xy)*.032;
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
      uniforms: {
        ...common,
        ...pose,
        skin: { value: mat.map },
        tint: { value: mat.map ? mat.color : mat.emissive },
      },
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
