// Lighting: a photographic softbox environment, plus ray-marched area shadows and
// ambient occlusion computed in the shader from distance fields of both devices.
import * as THREE from 'three';

// Highlight roll-off only: product blacks and hues stay true.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    color = max( color * toneMappingExposure - .0035, 0. ); float p = max( color.r, max( color.g, color.b ) ); const float s = .72;
    if ( p < s ) return color; float d = 1. - s, q = 1. - d * d / ( p + d - s ); color *= q / p;
    return mix( color, vec3( q ), 1. - 1. / ( .15 * ( p - q ) + 1. ) ); }` );

export const U = {
  uZoneInv: { value: new THREE.Matrix4() }, uFlowInv: { value: new THREE.Matrix4() }, uBodyInv: { value: new THREE.Matrix4() },
  uKeyDir: { value: new THREE.Vector3(-0.62, 1.05, 0.62).normalize() }, uKeyCol: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(1, 1, 1) }, uBg: { value: new THREE.Color() }, uSelf: { value: 1 }, uSolid: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uFloor: { value: new THREE.Color() },
  uGP: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uGN: { value: [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1)] },
  uGC: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
};

const SDF = /* glsl */`
uniform mat4 uZoneInv, uFlowInv, uBodyInv;
uniform vec3 uKeyDir; uniform float uSelf; uniform vec3 uGP[2]; uniform vec3 uGN[2]; uniform vec3 uGC[2];
float sbox(vec3 p, vec3 b, float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float sbox2(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float sext(float d, float z){ return min(max(d,z),0.)+length(max(vec2(d,z),0.)); }
float sdZone(vec3 p){ vec3 s=min(p*p,vec3(9.6)); // same crown as the mesh
  vec3 q=abs(p)+.00667*(s.yzx+s.zxy)-2.28; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.72; }
float sdFlow(vec3 f, vec3 p){ // f: dock space, p: tilted body space
  float slab=sbox(f-vec3(0.,.47,-1.1),vec3(5.32,.46,2.34),.14);
  float body=sext(sbox2(p.xy,vec2(5.32,3.57),1.15),abs(p.z)-1.075);
  float dl=length(p.xy-vec2(4.03,2.32));
  body=max(body,-max(min(dl-1.31,max(3.17-p.x,1.49-p.y)),-p.z)); // corner notch that houses the dial
  float dial=sext(dl-1.17,abs(p.z-.66)-.65);
  float lip=sbox(p-vec3(0.,-4.45,0.),vec3(5.36,.86,1.12),.06); lip=max(lip,-f.y);
  float back=sbox(p-vec3(0.,-1.6,-1.31),vec3(5.2,2.6,.17),.1);
  return min(min(min(body,dial),min(lip,back)),slab);
}
vec3 tp(mat4 m, vec3 p){ return (m*vec4(p,1.)).xyz; }
float studioAO(vec3 p, vec3 n, float floorOn){
  vec3 z0=tp(uZoneInv,p), f0=tp(uFlowInv,p), b0=tp(uBodyInv,p); mat3 zm=mat3(uZoneInv), fm=mat3(uFlowInv), bm=mat3(uBodyInv);
  bool nz=dot(z0,z0)<67., nf=dot(f0-vec3(0.,3.9,0.),f0-vec3(0.,3.9,0.))<104.; if(!nz&&!nf&&floorOn<.5) return 1.;
  vec3 zn=zm*n, fn=fm*n, bn=bm*n; float o=0., h=.1, w=.16;
  for(int i=0;i<6;i++){ float d=h; if(nz) d=min(d,sdZone(z0+zn*h)); if(nf) d=min(d,sdFlow(f0+fn*h,b0+bn*h)); if(floorOn>.5) d=min(d,p.y+n.y*h); o+=w*clamp((h-d)/h,0.,1.); h*=1.95; w*=1.03; }
  return clamp(1.-o,0.,1.);
}
// Area-light visibility: march only the part of the ray inside each device's bounding sphere.
bool span(vec3 o, vec3 d, vec3 c, float r, out float t, out float e){ o-=c; float b=dot(o,d), k=b*b-dot(o,o)+r*r; if(k<0.) return false; k=sqrt(k); t=max(-b-k,.05); e=-b+k; return e>.05; }
float studioShadow(vec3 ro){
  const float W=.17; float res=1., t, e;
  vec3 o=tp(uZoneInv,ro), d=mat3(uZoneInv)*uKeyDir;
  if(span(o,d,vec3(0.),8.2,t,e)) for(int i=0;i<18;i++){ float h=sdZone(o+d*t); res=min(res,h/(W*t)); t+=clamp(h,.09,1.6); if(res<-1.||t>e) break; }
  o=tp(uFlowInv,ro); d=mat3(uFlowInv)*uKeyDir;
  if(res>-1.&&span(o,d,vec3(0.,3.9,0.),10.8,t,e)){ vec3 bo=tp(uBodyInv,ro), bd=mat3(uBodyInv)*uKeyDir;
    for(int i=0;i<30;i++){ float h=sdFlow(o+d*t,bo+bd*t); res=min(res,h/(W*t)); t+=clamp(h*.9,.09,1.6); if(res<-1.||t>e) break; } }
  res=max(res,-1.); return .25*(1.+res)*(1.+res)*(2.-res);
}
vec3 screenGlow(vec3 p, vec3 n){
  vec3 e=vec3(0.);
  for(int i=0;i<2;i++){ vec3 L=uGP[i]-p; float d2=dot(L,L); L/=sqrt(d2); e+=uGC[i]*max(dot(n,L)*.85+.15,0.)*max(dot(-L,uGN[i]),0.)/(d2+9.); }
  return e;
}`;

/** Give a standard/physical material the studio's shadows, occlusion and screen spill. */
export function studio(mat, { cavity = false, parallax = 0, uvPerCm = null } = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vToCam; ${cavity ? 'attribute float cavity; varying float vCav;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWP=(modelMatrix*vec4(transformed,1.)).xyz; vToCam=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-transformed; ${cavity ? 'vCav=cavity;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vToCam; ${cavity ? 'varying float vCav;' : ''}\n${SDF}`)
      .replace('#include <aomap_fragment>', /* glsl */`
        vec3 wN=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
        float ao=mix(1.,studioAO(vWP,wN,1.),uSelf); ${cavity ? 'ao*=vCav;' : ''}
        float sh=dot(wN,uKeyDir)>0. ? mix(1.,studioShadow(vWP+wN*.05),uSelf) : 0.; ${cavity ? 'sh*=mix(.45,1.,vCav);' : ''}
        reflectedLight.directDiffuse*=sh; reflectedLight.directSpecular*=sh;
        reflectedLight.indirectDiffuse*=ao;
        reflectedLight.directDiffuse+=screenGlow(vWP,wN)*BRDF_Lambert(diffuseColor.rgb);
        #ifdef USE_SHEEN
          sheenSpecularIndirect*=ao; sheenSpecularDirect*=sh;
        #endif
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect*=ao; clearcoatSpecularDirect*=sh;
        #endif
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),ao,material.roughness);`);
    if (parallax) // the LEDs sit a little below the surface of the glass
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`
        vec2 pOff=-vToCam.xy/max(vToCam.z,.2)*${parallax.toFixed(3)}*vec2(${uvPerCm[0].toFixed(5)},${uvPerCm[1].toFixed(5)});
        totalEmissiveRadiance*=texture2D(emissiveMap,vEmissiveMapUv+pOff).rgb;`);
  };
  mat.customProgramCacheKey = () => `studio${cavity}${parallax}`;
  return mat;
}

export function makeStage() {
  const g = new THREE.Group();
  const common = /* glsl */`
    float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    uniform vec2 uRes; float vig(){ vec2 q=(gl_FragCoord.xy/uRes-vec2(.5,.54))*vec2(1.,1.15); return 1.1-.62*smoothstep(.08,1.,length(q)); }
    #define FINISH(c) gl_FragColor=vec4((c)*vig(),1.);`;
  const vs = 'varying vec3 vWP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U, vertexShader: vs, fragmentShader: `varying vec3 vWP; uniform vec3 uKeyCol,uAmb,uBg,uFloor; uniform float uSolid;\n${SDF}${common}
      void main(){
        vec3 n=vec3(0.,1.,0.); float r=length(vWP.xz);
        float near=1.-smoothstep(34.,60.,r);
        float ao=1., sh=1.;
        if(near>0.){ ao=studioAO(vWP,n,0.); sh=studioShadow(vWP+vec3(0.,.02,0.)); }
        ao=mix(1.,ao*ao*.35+ao*.65,near*uSolid); sh=mix(1.,sh,near*uSolid);
        float grain=1.+(h12(floor(vWP.xz*38.))-.5)*.018*(1.-smoothstep(12.,40.,distance(cameraPosition,vWP)*.8));
        vec3 c=uFloor*grain*(uAmb*ao+uKeyCol*uKeyDir.y*sh)+uFloor*screenGlow(vWP,n)*.32;
        c=mix(c,uBg,smoothstep(16.,95.,r));
        FINISH(c)
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(h12(gl_FragCoord.xy)-.5)/200.;
      }`,
  }));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(290, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: U, vertexShader: vs, depthWrite: false,
    fragmentShader: `varying vec3 vWP; uniform vec3 uBg;${common}
      void main(){ vec3 c=uBg*(1.+.05*smoothstep(0.,140.,vWP.y)); FINISH(c)
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(h12(gl_FragCoord.xy)-.5)/200.; }`,
  }));
  g.add(dome, floor);
  return g;
}

export function makeEnvironment(renderer) {
  const s = new THREE.Scene();
  const card = (w, h, pos, k, tint = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  const room = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; void main(){ float t=smoothstep(-.5,.8,p.y); gl_FragColor=vec4(mix(vec3(.30,.295,.29),vec3(.42,.43,.45),t),1.); }',
  }));
  s.add(room);
  card(18, 13, [-9, 18, 6], 7.5, 0xfffaf2);   // key softbox, overhead left
  card(7, 22, [23, 7, 7], 4.6, 0xf1f5ff);     // tall right strip
  card(24, 5, [2, 13, -20], 5);               // rim from behind
  card(2.6, 18, [-22, 7, 9], 4.6, 0xfff4e6);    // left strip
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.012);
  pm.dispose();
  return rt.texture;
}

// Tiling micro-surface: normal map + roughness variation from filtered noise.
export function microSurface(size = 512, blur = 1, strength = 2, seed = 7) {
  let r = seed * 16807 % 2147483647; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  let h = Float32Array.from({ length: size * size }, rnd);
  for (let k = 0; k < blur; k++) {
    const o = new Float32Array(h.length);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += h[((y + j + size) % size) * size + (x + i + size) % size];
      o[y * size + x] = s / 9;
    }
    h = o;
  }
  const n = new Uint8Array(size * size * 4), ro = new Uint8Array(size * size * 4);
  let lo = 9, hi = -9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (a, b) => (h[((b + size) % size) * size + (a + size) % size] - lo) / (hi - lo);
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    n.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], i);
    const q = 175 + 80 * at(x, y); ro.set([q, q, q, 255], i);
  }
  return [n, ro].map(d => {
    const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
  });
}

/** Fade a device's outer materials to thin glass for the X-ray view. */
export function ghost(mats, k) {
  for (const m of mats) { const on = k > 0.002; if (m.transparent !== on) { m.transparent = on; m.needsUpdate = true; } m.opacity = 1 - 0.84 * k; m.depthWrite = k < 0.5; }
}
