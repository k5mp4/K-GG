float noiseDiffuseFiniteFloat(float value, float fallback) {
  return value == value && abs(value) < 1000000000.0 ? value : fallback;
}

vec2 noiseDiffuseSourceUv(vec2 globalUv, vec2 safeResolution, vec2 safeTileResolution) {
  return clamp(
    (globalUv * safeResolution - u_tileOffset) / safeTileResolution,
    0.0,
    1.0
  );
}

void main() {
  vec2 safeResolution = max(vec2(
    noiseDiffuseFiniteFloat(u_fullResolution.x, 1.0),
    noiseDiffuseFiniteFloat(u_fullResolution.y, 1.0)
  ), vec2(1.0));
  vec2 safeTileResolution = max(u_tileResolution, vec2(1.0));
  vec2 globalCoord = gl_FragCoord.xy + u_tileOffset;
  vec2 globalUv = globalCoord / safeResolution;
  float diffuseScatter = clamp(u_diffuseScatter, 0.0, 300.0);
  bool diffuseActive = u_diffuseEnabled && u_diffuseMode <= 1 && diffuseScatter > 0.0;
  bool measureStretch = u_noiseEnabled && diffuseActive && u_diffuseLinkContrast != 0.0;
  vec2 stretchStep = diffuseLinkStep(safeResolution) / safeResolution;
  vec2 noiseUv = globalUv;
  vec2 stretchX = vec2(0.0);
  float diffuseGain = 1.0;
  // One call site: every copy of the Noise dispatcher adds to the compile time.
  for (int i = 0; i < 3; i++) {
    if (i > 0 && !measureStretch) break;
    vec2 steppedUv = stackNoiseUv(globalUv + stretchStep * vec2(i == 1 ? 1.0 : 0.0, i == 2 ? 1.0 : 0.0));
    if (i == 0) noiseUv = steppedUv;
    else if (i == 1) stretchX = steppedUv - noiseUv;
    else diffuseGain = diffuseLinkGain(stretchX, steppedUv - noiseUv, safeResolution, u_noiseAmount * u_noiseScale);
  }
  vec2 sampleGlobalCoord = noiseUv * safeResolution;

  // This is the stack equivalent of the legacy Generator's
  // Noise -> Diffuse order: Noise changes the sample coordinate first, then
  // Diffuse adds its global-coordinate displacement to that coordinate.
  // Sampling the source texture for the adaptive factor at noiseUv preserves
  // the same pre-Diffuse color domain without creating an intermediate FBO.
  if (diffuseActive) {
    vec2 noiseSampleUv = noiseDiffuseSourceUv(noiseUv, safeResolution, safeTileResolution);
    vec4 noiseColor = texture2D(u_sourceTex, noiseSampleUv);
    float adaptiveFactor = u_diffuseAdaptiveEnabled
      ? diffuseCurveValue(diffuseAdaptiveInput(noiseColor.rgb), false)
      : 1.0;
    if (u_diffuseColorPick > 0) {
      gl_FragColor = diffusePickColor(sampleGlobalCoord, noiseColor, globalCoord, diffuseScatter * adaptiveFactor * diffuseGain);
      return;
    }
    sampleGlobalCoord += diffusePanelDisplacement(globalCoord)
      * diffuseScatter
      * adaptiveFactor
      * diffuseGain;
  }

  vec2 sampleUv = noiseDiffuseSourceUv(
    sampleGlobalCoord / safeResolution,
    safeResolution,
    safeTileResolution
  );
  gl_FragColor = texture2D(u_sourceTex, sampleUv);
}
