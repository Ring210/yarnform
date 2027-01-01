import * as THREE from 'three'

// Standard PBR yarn plus a Fresnel rim that reads as a soft fibre halo.
export function makeYarnMaterial(textures) {
  const material = new THREE.MeshStandardMaterial({
    map: textures.diffuse,
    normalMap: textures.normal,
    roughnessMap: textures.roughness,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 1,
    metalness: 0,
    vertexColors: true,
  })
  material.userData.rim = { value: 0.55 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rim = material.userData.rim
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float rim;')
      .replace('#include <opaque_fragment>', `
        float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
        float fresnel = pow(1.0 - clamp(facing, 0.0, 1.0), 3.0);
        outgoingLight += (diffuseColor.rgb * 0.85 + vec3(0.06)) * fresnel * rim;
        #include <opaque_fragment>`)
  }
  return material
}

// A thin second skin of broken-up, edge-weighted alpha: stray fibres.
export function makeFuzzMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { lift: { value: 0.06 } },
    vertexShader: /* glsl */`
      attribute vec3 tint;
      uniform float lift;
      varying vec3 vTint;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vTint = tint;
        vUv = uv;
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position + normal * lift, 1.0);
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vTint;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        float edge = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float strand = hash(floor(vec2(vUv.x * 90.0 + vUv.y * 23.0, vUv.y * 70.0)));
        float alpha = smoothstep(0.62, 1.0, strand) * smoothstep(0.35, 0.95, edge) * 0.55;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vTint * 1.15 + 0.04, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
