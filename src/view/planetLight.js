// Planet lighting. three.js lights a scene as if it were flat: one sun colour everywhere and a hemisphere light
// whose "up" is the world +Y. On a round toy planet that lights the night side and gives every place the same noon.
// This patch makes the lighting of each pixel follow its own local sky:
//   - sunlight is reddened by the air it crosses (white at noon, golden, then orange-red at the horizon) and is
//     gone once the sun has set there, so the night side is dark and the terminator glows;
//   - sky light (the hemisphere light) uses the local up direction, turns pink-violet around sunrise and sunset
//     and fades to a dim blue moonlight at night.
// It reads the sun from the scene's first directional light and the day colours from the hemisphere light, so
// skySpace.js still sets the overall levels. Materials need nothing extra (Lambert, Standard, the sea).
import * as THREE from 'three';

const PARS = /* glsl */ `
// ---- Planet lighting (planetLight.js) ----
vec3 planetUpView( const in vec3 posView ) { return normalize( posView - viewMatrix[ 3 ].xyz ); }
float planetSunElev( const in vec3 posView, const in vec3 sunView ) { return dot( planetUpView( posView ), sunView ); }
// Sunlight after the air: e is the sine of the sun's height above the local horizon.
vec3 planetSunColor( const in float e ) {
  float airmass = 1.0 / ( max( e, 0.0 ) + 0.10 );
  vec3 tint = exp( - vec3( 0.040, 0.115, 0.32 ) * max( airmass - 0.91, 0.0 ) );
  return tint * smoothstep( - 0.03, 0.035, e );
}
// How much light the local sky gives: 1 by day, falling through twilight to a small moonlit floor at night.
float planetSkyLevel( const in vec3 posView ) {
  #if NUM_DIR_LIGHTS > 0
    return mix( 0.07, 1.0, smoothstep( - 0.22, 0.30, planetSunElev( posView, directionalLights[ 0 ].direction ) ) );
  #else
    return 1.0;
  #endif
}
// Sky light from the local sky dome.
vec3 planetSkyIrradiance( const in HemisphereLight hemiLight, const in vec3 normal, const in vec3 posView ) {
  vec3 upV = planetUpView( posView );
  float w = 0.5 * dot( normal, upV ) + 0.5;
  vec3 day = mix( hemiLight.groundColor, hemiLight.skyColor, w );
  #if NUM_DIR_LIGHTS > 0
    float e = dot( upV, directionalLights[ 0 ].direction );
  #else
    float e = 1.0;
  #endif
  float lightK = pow( smoothstep( - 0.20, 0.30, e ), 1.5 );      // the sky keeps glowing a while after sunset
  float dusk = exp( - pow( ( e + 0.03 ) / 0.15, 2.0 ) );          // pink-violet around sunrise and sunset
  day *= mix( vec3( 1.0 ), vec3( 1.12, 0.72, 0.80 ), dusk );
  vec3 night = mix( vec3( 0.030, 0.035, 0.052 ), vec3( 0.060, 0.080, 0.150 ), w );   // moonlight: dim and blue
  return mix( night, day, lightK );
}
`;

export function installPlanetLight() {
  const C = THREE.ShaderChunk;
  if (C.lights_pars_begin.includes('planetSkyIrradiance')) return;
  const dirFrom = 'getDirectionalLightInfo( directionalLight, directLight );';
  const hemiFrom = 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );';
  if (!C.lights_fragment_begin.includes(dirFrom) || !C.lights_fragment_begin.includes(hemiFrom)) {
    console.warn('planetLight: three.js lighting chunk changed; planet lighting is off');
    return;
  }
  C.lights_pars_begin += PARS;
  C.lights_fragment_begin = C.lights_fragment_begin
    .replace(dirFrom, `${dirFrom}\n\t\tdirectLight.color *= planetSunColor( planetSunElev( geometryPosition, directionalLight.direction ) );`)
    .replace(hemiFrom, 'irradiance += planetSkyIrradiance( hemisphereLights[ i ], geometryNormal, geometryPosition );');
}
