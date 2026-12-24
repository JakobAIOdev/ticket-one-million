/**
 * Global shader tweaks, applied once (before any material compiles), so every module's materials share them:
 * 1. Fog: distance haze that thins with height and glows warm towards the sun.
 * 2. Sun: two directional lights act as cascades. Light 0 has the sharp dynamic shadow near the camera, light 1 the static
 *    one for the whole site. Exactly one of them lights a fragment. Only active when a scene has exactly two shadow lights.
 */
import * as THREE from 'three';
const C = THREE.ShaderChunk as unknown as Record<string, string>;
let done = false;
export function patchShaders(sun: THREE.Vector3): void {
  if (done) return; done = true;
  const f = (n: number) => n.toFixed(5);
  C.fog_pars_vertex = `#ifdef USE_FOG
    varying float vFogDepth; varying vec3 vFogDir;
  #endif`;
  C.fog_vertex = `#ifdef USE_FOG
    vFogDepth = length(mvPosition.xyz); vFogDir = transpose(mat3(viewMatrix)) * mvPosition.xyz;
  #endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogDir;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear; uniform float fogFar;
    #endif
  #endif`;
  C.fog_fragment = `#ifdef USE_FOG
    float fogDist = length(vFogDir); // per fragment: length() does not interpolate linearly over huge triangles
    #ifdef FOG_EXP2
      float yAvg = max(0.0, cameraPosition.y + vFogDir.y * 0.5);
      float fogFactor = 1.0 - exp(-fogDensity * fogDist * mix(1.0, 0.45, smoothstep(0.0, 90.0, yAvg)));
      fogFactor *= smoothstep(4.0, 60.0, fogDist);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, fogDist);
    #endif
    vec3 fogD = vFogDir / max(fogDist, 1e-3);
    float fogSun = pow(max(0.0, dot(normalize(fogD.xz + 1e-4), normalize(vec2(${f(sun.x)}, ${f(sun.z)})))), 3.0);
    vec3 fogC = mix(fogColor, fogColor * vec3(1.12, 1.0, 0.80), fogSun);
    fogC = mix(fogC, vec3(0.50, 0.60, 0.72), 0.55 * smoothstep(0.08, 0.6, fogD.y));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, fogFactor);
  #endif`;
  const anchor = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (!C.lights_fragment_begin!.includes(anchor)) { console.warn('sun cascade patch: anchor missing'); return; }
  C.lights_fragment_begin = C.lights_fragment_begin!.replace(anchor, `${anchor}
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
    { vec3 sc = abs(vDirectionalShadowCoord[ 0 ].xyz - 0.5) * 2.0; float nearSun = 1.0 - smoothstep(0.86, 0.98, max(sc.x, max(sc.y, sc.z)));
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= nearSun;
      #elif UNROLLED_LOOP_INDEX == 1
        directLight.color *= 1.0 - nearSun;
      #endif
    }
    #endif`);
}
