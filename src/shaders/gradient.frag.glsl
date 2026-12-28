
  uniform int u_gradientType; // 0=linear, 1=radial, 2=fourcolor, 3=diamond, 4=angle, 5=bezier, 6=mesh, 7=freeform
  uniform vec2 u_gradAnchor0;
  uniform vec2 u_gradAnchor1;
  uniform vec2 u_gradAnchor2;
  uniform vec2 u_gradAnchor3;
  uniform vec2 u_gradBezierCp0;
  uniform vec2 u_gradBezierCp1;
  uniform vec2 u_meshCorner0;
  uniform vec2 u_meshCorner1;
  uniform vec2 u_meshCorner2;
  uniform vec2 u_meshCorner3;
  uniform vec2 u_meshBottomCp0;
  uniform vec2 u_meshBottomCp1;
  uniform vec2 u_meshRightCp0;
  uniform vec2 u_meshRightCp1;
  uniform vec2 u_meshTopCp0;
  uniform vec2 u_meshTopCp1;
  uniform vec2 u_meshLeftCp0;
  uniform vec2 u_meshLeftCp1;
  uniform vec4 u_meshColorPositions;

  uniform bool u_noiseEnabled;
  uniform int u_noiseType;
  uniform float u_noiseAmount;
  uniform float u_noiseScale;
  uniform int u_noiseOctaves;
  uniform float u_noiseEvolution;
  uniform bool u_diffuseEnabled;
  uniform int  u_diffuseMode;
  uniform float u_diffuseScatter;
  uniform float u_diffuseGrain;
  uniform float u_diffuseSeed;
  uniform float u_diffuseDitherThreshold;
  uniform bool u_diffuseAdaptiveEnabled;
  uniform int u_diffuseAdaptiveChannel; // 0=luminance, 1=hue, 2=saturation
  uniform bool u_diffuseGrainAdaptiveEnabled;
  uniform float u_diffuseGrainAdaptiveAmount;
  uniform int u_diffuseHalftoneShape; // 0=circle, 1=square
  uniform float u_diffuseHalftoneSize;
  uniform vec3 u_diffuseBackgroundColor;
  uniform sampler2D u_diffuseAsciiAtlas;
  uniform float u_diffuseAsciiCount;
  uniform float u_diffuseAsciiColumns;
  uniform float u_diffuseAsciiRows;
  uniform float u_diffuseAsciiRotation;
  uniform sampler2D u_diffuseCurve;

  uniform sampler2D u_gradientRamp;
  uniform sampler2D u_meshGradient;
  uniform float u_rampRepeat;
  uniform bool u_sourceImageEnabled;
  uniform sampler2D u_sourceImage;
  uniform bool u_imageGradientEnabled;
  uniform sampler2D u_imageGradient;
  uniform vec2 u_imageGradientSize;
  uniform int u_imageGradientChannel;
  uniform float u_imageGradientAnchorInfluence;
  uniform bool u_imageMaskEnabled;
  uniform sampler2D u_imageMask;

  uniform bool u_slitEnabled;
  uniform int u_slitMode;
  uniform float u_slitAngle;
  uniform int u_slitWaveType; // 0=sine, 1=sawtooth, 2=semicircle
  uniform float u_slitWaveHeight;
  uniform int u_slitPolygonSides;
  uniform float u_slitOffsetAngle; // スリットオフセット方向（u_slitAngle からの相対ラジアン）
  uniform float u_slitWidth;
  uniform float u_slitOffset;
  uniform float u_slitVariance;
  uniform vec2 u_slitParams;   // .x = slitPhase (px offset), .y = slitSeed
  // 複数スリットの幅オフセット（スリットインデックス昇順にソート済み、最大32エントリ）
  // 各 vec4 の .xy = (slitIdx, delta), .zw = 次エントリ。slitIdx = -9999 は空エントリ。
  uniform vec4 u_slitDelta01;
  uniform vec4 u_slitDelta23;
  uniform vec4 u_slitDelta45;
  uniform vec4 u_slitDelta67;
  uniform vec4 u_slitDelta89;
  uniform vec4 u_slitDeltaAB;
  uniform vec4 u_slitDeltaCD;
  uniform vec4 u_slitDeltaEF;
  uniform vec4 u_slitDeltaGH;
  uniform vec4 u_slitDeltaIJ;
  uniform vec4 u_slitDeltaKL;
  uniform vec4 u_slitDeltaMN;
  uniform vec4 u_slitDeltaOP;
  uniform vec4 u_slitDeltaQR;
  uniform vec4 u_slitDeltaST;
  uniform vec4 u_slitDeltaUV;
  uniform bool u_slitAnimEnabled;
  uniform float u_slitAnimTime;
  uniform int u_slitAnimMode;  // 0=unidirectional(fract), 1=pingpong(sin)
  uniform bool u_slitNoiseAfter; // false=Slit -> Noise, true=Noise -> Slit
  uniform bool u_slitPixelPerfect; // true=スリット位置・サンプル移動をキャンバス1px単位に丸める
  uniform vec3 u_slitEdge; // .x = コーナー半径(px), .y = 角丸にする端(0=none,1=start,2=end,3=both,4=random), .z = 形状(0=round,1=bevel)
  uniform vec4 u_slitEdgeBar; // .x = バー長（帯方向のキャンバス長に対する比）, .y = 長さのばらつき, .z = 模様が繰り返すバーの本数, .w = 流れる速度のばらつき

  // Manual Distort
  uniform bool u_manualDistortEnabled;
  uniform sampler2D u_manualDistortMap;
  uniform float u_manualDistortMaxDisplacement;
  uniform float u_manualDistortSmoothStrength;
  uniform float u_manualDistortSmoothRadius;

  // タイルレンダリング用: タイル単位で描画する際、gl_FragCoord に加算して
  // u_resolution（最終出力サイズ）空間でのグローバル座標を得る。
  // 通常レンダリングでは vec2(0.0) でデフォルト動作。
  uniform vec2 u_tileOffset;
  uniform vec2 u_tileSize;

  vec2 cubicBezierPoint(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float t) {
    float mt = 1.0 - t;
    return mt * mt * mt * p0 + 3.0 * mt * mt * t * p1 + 3.0 * mt * t * t * p2 + t * t * t * p3;
  }

  vec2 cubicBezierDerivative(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float t) {
    float mt = 1.0 - t;
    return 3.0 * mt * mt * (p1 - p0) + 6.0 * mt * t * (p2 - p1) + 3.0 * t * t * (p3 - p2);
  }

  vec2 cubicBezierSecondDerivative(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float t) {
    return 6.0 * (1.0 - t) * (p2 - 2.0 * p1 + p0) + 6.0 * t * (p3 - 2.0 * p2 + p1);
  }

  vec2 safeNormalize2(vec2 v, vec2 fallback) {
    float len = length(v);
    if (len < 1.0e-5) {
      float fallbackLen = length(fallback);
      return fallbackLen < 1.0e-5 ? vec2(0.0, 1.0) : fallback / fallbackLen;
    }
    return v / len;
  }

  float computeBezierGradientBase(vec2 uv) {
    vec2 p0 = u_gradAnchor0 * u_resolution;
    vec2 p1 = u_gradBezierCp0 * u_resolution;
    vec2 p2 = u_gradBezierCp1 * u_resolution;
    vec2 p3 = u_gradAnchor1 * u_resolution;
    vec2 target = uv * u_resolution;
    float axisLen = max(
      length(p1 - p0) + length(p2 - p1) + length(p3 - p2),
      max(length(p3 - p0), 1.0)
    );
    float bestT = 0.0;
    float bestD = 1.0e20;

    for (int i = 0; i <= 24; i++) {
      float t = float(i) / 24.0;
      vec2 p = cubicBezierPoint(p0, p1, p2, p3, t);
      vec2 d = target - p;
      float dist2 = dot(d, d);
      if (dist2 < bestD) {
        bestD = dist2;
        bestT = t;
      }
    }

    float t = bestT;
    for (int i = 0; i < 6; i++) {
      vec2 p = cubicBezierPoint(p0, p1, p2, p3, t);
      vec2 d1 = cubicBezierDerivative(p0, p1, p2, p3, t);
      vec2 d2 = cubicBezierSecondDerivative(p0, p1, p2, p3, t);
      vec2 r = p - target;
      float denom = dot(d1, d1) + dot(r, d2);
      if (abs(denom) > 1.0e-5) {
        t = clamp(t - dot(r, d1) / denom, 0.0, 1.0);
      }
    }

    vec2 curvePoint = cubicBezierPoint(p0, p1, p2, p3, t);
    bestD = dot(target - curvePoint, target - curvePoint);
    bestT = t;

    vec2 startDir = safeNormalize2(cubicBezierDerivative(p0, p1, p2, p3, 0.0), p3 - p0);
    float startS = dot(target - p0, startDir);
    if (startS < 0.0) {
      vec2 startRayPoint = p0 + startDir * startS;
      float startD = dot(target - startRayPoint, target - startRayPoint);
      if (startD < bestD) {
        bestD = startD;
        bestT = startS / axisLen;
      }
    }

    vec2 endDir = safeNormalize2(cubicBezierDerivative(p0, p1, p2, p3, 1.0), p3 - p0);
    float endS = dot(target - p3, endDir);
    if (endS > 0.0) {
      vec2 endRayPoint = p3 + endDir * endS;
      float endD = dot(target - endRayPoint, target - endRayPoint);
      if (endD < bestD) {
        bestD = endD;
        bestT = 1.0 + endS / axisLen;
      }
    }

    if (bestT != bestT) bestT = 0.0;
    return bestT;
  }

  // --- Surface patterns ------------------------------------------------------
  // Noise types that choose the Ramp position instead of moving the coordinates:
  // pure functions of position and loop phase, so tiles, seeking and loops agree.
  // `p` uses half of the canvas' shorter side as the unit. Only one of them is
  // active, so they share their uniforms. KGG_PATTERN is its SURFACE_PATTERN_TYPE_MAP
  // value: the compiler inlines the gradient at every place that samples it, and
  // all patterns together take minutes on Direct3D. Without it the plain gradient
  // is drawn, which is shown until the pattern's program is ready.
#if !defined(KGG_PATTERN)
#define KGG_PATTERN 0
#endif
  // Light that reaches the last evaluated point; below 1 only in the shadows of Strata and Scales.
  float patternShade = 1.0;

#if KGG_PATTERN > 0
  uniform vec4 u_patternA;
  uniform vec4 u_patternB;
  uniform vec2 u_patternSeedPhase; // variation, loop phase
  // Shapes outline: follow amount, reach (units); centre and extent (pixels); cos/sin.
  // The signed distance is in u_patternField.
  uniform sampler2D u_patternField;
  uniform vec2 u_contour;
  uniform vec4 u_contourBox;
  uniform vec2 u_contourRotation;

  // Position in the box of the shape: 0..1, bottom-up.
  vec2 contourBoxPosition(vec2 pixel) {
    vec2 d = pixel - u_contourBox.xy;
    vec2 local = vec2(
      u_contourRotation.x * d.x + u_contourRotation.y * d.y,
      u_contourRotation.x * d.y - u_contourRotation.y * d.x
    );
    return local / u_contourBox.zw + 0.5;
  }

  float contourDistance(vec2 p) {
    float halfShort = min(u_resolution.x, u_resolution.y) * 0.5;
    vec2 q = contourBoxPosition(p * halfShort + u_resolution * 0.5);
    q.y = 1.0 - q.y;
    vec2 inside = clamp(q, 0.0, 1.0);
    float px = texture2D(u_patternField, inside).r * u_contourBox.z + length((q - inside) * u_contourBox.zw);
    return px / halfShort;
  }

  // x: weight of the outline, the follow amount at the edge and 0 from the reach on.
  // y: integral of x over the distance in reach units, a third of the amount at the end.
  vec2 contourFollow(float d) {
    float x = min(abs(d) / u_contour.y, 1.0);
    return u_contour.x * vec2((1.0 - x) * (1.0 - x), x * (1.0 - x + x * x / 3.0));
  }

  float patternHash(vec2 cell) {
    highp vec3 a = fract(cell.xyx * 0.1031);
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
  }

  float patternNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(
      mix(patternHash(i), patternHash(i + vec2(1.0, 0.0)), f.x),
      mix(patternHash(i + vec2(0.0, 1.0)), patternHash(i + 1.0), f.x),
      f.y
    );
  }

  float patternFbm(vec2 p) {
    return patternNoise(p) * 0.68
      + patternNoise(mat2(0.6967, -0.7174, 0.7174, 0.6967) * p * 2.03 + 7.1) * 0.24
      + patternNoise(mat2(-0.3233, -0.9463, 0.9463, -0.3233) * p * 4.1 + 3.0) * 0.08;
  }

  vec2 patternPoint(vec2 p) {
    return p / u_patternA.y + vec2(1.7, -1.3) * u_patternSeedPhase.x;
  }

  vec2 patternOrbit(float radius) {
    float loop = 6.28318530718 * u_patternSeedPhase.y;
    return radius * vec2(cos(loop), sin(loop));
  }

  // One set of lines; it fades to its average before it gets finer than the pixels.
  float flowWave(float a, float lines, float perPixel) {
    return 0.5 + 0.5 * cos(6.28318530718 * a * lines) * (1.0 - smoothstep(0.25, 0.5, perPixel));
  }

  float flowBroad(vec2 p) {
    vec2 q = patternPoint(p);
    float loop = 6.28318530718 * u_patternSeedPhase.y;
    return 0.5 + 0.27 * sin(q.x * 1.7 + q.y * 1.1 + loop) + 0.23 * sin(q.y * 2.3 - q.x * 0.9 + 1.7 - loop);
  }

#if KGG_PATTERN == 1
  // --- Flow Lines -----------------------------------------------------------
  // Isolines of a smooth stream function. The number of lines doubles where
  // the field spreads out, so the spacing stays even without stored state.
  // u_patternA: lines per unit, bend size, contrast.

  float flowStream(vec2 p) {
    vec2 q = patternPoint(p);
    float loop = 6.28318530718 * u_patternSeedPhase.y;
    float stream = sin(q.x * 1.6 + 0.4) * cos(q.y * 1.3 - 0.6)
      + 0.55 * sin(q.x * 2.1 + q.y * 2.6 + 1.1 + 0.35 * sin(loop))
      + 0.3 * sin(q.y * 4.1 - q.x * 1.9 + 0.3 * cos(loop));
    if (u_contour.x <= 0.0) return stream;
    // At the outline the stream is constant along the edge and grows with the
    // distance, so its isolines run parallel to the edge. `follow.y` is the
    // integral of the follow weight: it levels off exactly where the free
    // stream takes over. The weight falls steepest at the edge itself, so the
    // line spacing changes gradually and the lines stay unbroken. 4.5 exceeds
    // twice the largest free stream, so the spacing never collapses at the edge.
    float d = contourDistance(p);
    vec2 follow = contourFollow(d);
    return stream * (1.0 - follow.x) + 4.5 * sign(d) * follow.y;
  }

  float flowLinesT(float linearT, vec2 uv) {
    float unitsPerPixel = 2.0 / min(u_resolution.x, u_resolution.y);
    vec2 p = (uv - 0.5) * u_resolution * unitsPerPixel;
    const float e = 0.012;
    float a = flowStream(p);
    vec2 slope = vec2(flowStream(p + vec2(e, 0.0)), flowStream(p + vec2(0.0, e))) - a;
    float g = max(length(slope) / e, 0.7 / u_patternA.y);
    float level = max(log2(u_patternA.x / g), 1.0);
    float octave = floor(level);
    float lines = exp2(octave);
    // The phase shifts the field before the line count is applied and the count
    // is even, so whole cycles close the loop at every octave.
    a -= u_patternSeedPhase.y * 0.5;
    float perPixel = lines * g * unitsPerPixel;
    float w = mix(
      flowWave(a, lines, perPixel),
      flowWave(a, lines * 2.0, perPixel * 2.0),
      smoothstep(0.25, 0.75, level - octave)
    );
    float contrast = u_patternA.z;
    float base = clamp(linearT + (flowBroad(p) - 0.5) * 0.5 * contrast, 0.0, 1.0);
    return mix(base, w, contrast * mix(0.35, 1.0, flowBroad(p * 1.3 + 2.0)));
  }
#endif

#if KGG_PATTERN == 2
  // --- Agate ----------------------------------------------------------------
  // Bands of irregular tone along the contours of a smooth field.
  // u_patternA: bands per unit, size, contrast, fine bands. u_patternB.x: waver.
  float agateField(vec2 p) {
    vec2 q = patternPoint(p);
    vec2 orbit = patternOrbit(0.12);
    float warp = u_patternB.x;
    vec2 w = (vec2(patternNoise(q * 1.5 + orbit), patternNoise(q * 1.5 + vec2(31.7, 9.2) - orbit)) - 0.5) * warp;
    float field = (patternFbm(q * 0.8 + w * 1.1 + 3.0) - 0.5) * 1.5;
    float waver = (patternNoise(q * 3.1 + 5.3) - 0.5) * 0.14 * warp;
    if (u_contour.x <= 0.0) return field + waver;
    // Zero from the reach on, so the inside of the picture stays as it is.
    vec2 follow = contourFollow(contourDistance(p));
    return field * (1.0 - follow.x) + 2.4 * (follow.y - u_contour.x / 3.0) + waver;
  }

  // Tones along the golden ratio, so neighbours differ. The sequence repeats after `period`.
  float agateTone(float index, float period) {
    float n = mod(index, period);
    return fract(n * 0.618034 + 0.4 * patternHash(vec2(n, period)));
  }

  // Bands fade to the middle tone before they get finer than the pixels.
  float agateBand(float x, float bandsPerPixel, float period) {
    float i = floor(x);
    float edge = clamp(bandsPerPixel, 0.3, 1.0);
    float v = mix(agateTone(i, period), agateTone(i + 1.0, period), smoothstep(1.0 - edge, 1.0, x - i));
    return mix(v, 0.5, smoothstep(0.5, 1.0, bandsPerPixel));
  }

  float agateT(float linearT, vec2 uv) {
    float unitsPerPixel = 2.0 / min(u_resolution.x, u_resolution.y);
    vec2 p = (uv - 0.5) * u_resolution * unitsPerPixel;
    float e = max(0.004, unitsPerPixel);
    float a = agateField(p);
    vec2 slope = vec2(agateField(p + vec2(e, 0.0)), agateField(p + vec2(0.0, e))) - a;
    float perPixel = u_patternA.x * length(slope) / e * unitsPerPixel;
    // One cycle moves the bands by one period: inwards from the outline.
    float x = a * u_patternA.x - u_patternSeedPhase.y * 12.0;
    float tone = mix(agateBand(x, perPixel, 12.0), agateBand(x * 4.0, perPixel * 4.0, 48.0), 0.4 * u_patternA.w);
    // The two sets average towards the middle; widen them to reach both ends of the Ramp.
    tone = clamp((tone - 0.5) * 1.35 + 0.5, 0.0, 1.0);
    return mix(clamp(linearT, 0.0, 1.0), tone, u_patternA.z);
  }
#endif

#if KGG_PATTERN == 3
  // --- Strata ---------------------------------------------------------------
  // The gradient as a height field, cut into stacked sheets.
  // u_patternA: sheets, size, relief, blend. u_patternB: shadow, length, light direction.
  float patternBase(vec2 uv);

  // Height of the gradient near `strataOrigin`: x at that point, yz its slope over p.
  // Evaluating every gradient type at each step of the shadow would compile for minutes.
  vec2 strataOrigin;
  vec3 strataPlane;

  float strataHeight(vec2 p) {
    float h = clamp(strataPlane.x + dot(strataPlane.yz, p - strataOrigin), 0.0, 1.0);
    h += u_patternA.z * 1.6 * (patternFbm(patternPoint(p) * 1.05 + patternOrbit(0.13) + 2.0) - 0.5);
    h = clamp(h, 0.0, 1.0);
    // The edge stands on the second sheet: the lowest one has the background's
    // color, so the shape would look smaller than it is.
    if (u_contour.x > 0.0) h = mix(h, 1.05 / u_patternA.x, contourFollow(contourDistance(p)).x);
    return h;
  }

  float strataT(float linearT, vec2 uv) {
    float unitsPerPixel = 2.0 / min(u_resolution.x, u_resolution.y);
    vec2 p = (uv - 0.5) * u_resolution * unitsPerPixel;
    const float near = 0.01;
    vec2 offset = near / (unitsPerPixel * u_resolution);
    vec2 rise = vec2(patternBase(uv + vec2(offset.x, 0.0)), patternBase(uv + vec2(0.0, offset.y))) - linearT;
    // Angle jumps from 1 to 0 once per turn.
    rise -= floor(rise + 0.5);
    strataOrigin = p;
    strataPlane = vec3(linearT, rise / near);
    float sheets = u_patternA.x;
    float e = max(0.004, unitsPerPixel);
    float h = strataHeight(p);
    float slope = length(vec2(strataHeight(p + vec2(e, 0.0)), strataHeight(p + vec2(0.0, e))) - h) / e * sheets;
    // `edge` is the nearest step; `upper` is the pixel's share of the sheet above it.
    float edge = clamp(floor(h * sheets + 0.5), 1.0, sheets - 1.0);
    float upper = clamp((h * sheets - edge) / max(slope * unitsPerPixel, 0.0001) + 0.5, 0.0, 1.0);
    float t = mix((edge - 1.0 + upper) / (sheets - 1.0), h, u_patternA.w);

    // Look towards the light for a higher sheet. x: seen from below the edge, y: from above it.
    vec2 shadow = vec2(0.0);
    if (u_patternB.x > 0.0) {
      float stride = u_patternB.y / 8.0;
      float softness = max(slope * stride, 0.05);
      for (int i = 0; i < 8; i++) {
        float at = float(i) + 0.5;
        float above = strataHeight(p + u_patternB.zw * stride * at) * sheets - edge;
        vec2 hidden = clamp(vec2(above, above - 1.0) / softness + 0.5, 0.0, 1.0);
        if (edge >= sheets - 1.0) hidden.y = 0.0;
        shadow += hidden * (1.0 - at / 8.0) * 0.25;
      }
    }
    patternShade = 1.0 - u_patternB.x * mix(shadow.x, shadow.y, upper);
    return t;
  }
#endif

#if KGG_PATTERN == 4
  // --- Reaction-Diffusion ---------------------------------------------------
  // The simulated pattern is in u_patternField, on a grid that covers the canvas
  // or the box of the shape. u_patternA: strength, grid size.
  float reactionDiffusionT(float linearT, vec2 uv) {
    float base = clamp(linearT, 0.0, 1.0);
    if (u_patternA.x <= 0.0) return base;
    vec2 q = u_contour.x > 0.0 ? contourBoxPosition(uv * u_resolution) : uv;
    vec2 inside = step(vec2(0.0), q) * step(q, vec2(1.0));
    // Nothing grows outside the box. The canvas edge continues instead.
    float present = u_contour.x > 0.0 ? inside.x * inside.y : 1.0;
    // Smooth cubic filter in four linear samples: the grid is coarser than the picture.
    vec2 size = u_patternA.yz;
    vec2 at = q * size - 0.5;
    vec2 cell = floor(at);
    vec2 f = at - cell;
    vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
    vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
    vec2 w3 = f * f * f / 6.0;
    vec2 g0 = w0 + w1;
    vec2 g1 = 1.0 - g0;
    vec2 h0 = (cell - 0.5 + w1 / g0) / size;
    vec2 h1 = (cell + 1.5 + w3 / g1) / size;
    float value = g0.y * (g0.x * texture2D(u_patternField, h0).r + g1.x * texture2D(u_patternField, vec2(h1.x, h0.y)).r)
      + g1.y * (g0.x * texture2D(u_patternField, vec2(h0.x, h1.y)).r + g1.x * texture2D(u_patternField, h1).r);
    return mix(base, value * present, u_patternA.x);
  }
#endif

#if KGG_PATTERN == 5
  // --- Interference ---------------------------------------------------------
  // Two sets of rings; where they drift apart, broad bands appear.
  // u_patternA: lines per unit, bands, contrast, fine lines. u_patternB.x: waver.
  // x: position in the rings, y: offset between the two sets, both in lines.
  vec2 interferenceField(vec2 p) {
    float seed = u_patternSeedPhase.x;
    float loop = 6.28318530718 * u_patternSeedPhase.y;
    vec2 middle = 0.45 * vec2(cos(seed * 1.7 + 2.0), sin(seed * 2.3 + 1.0));
    vec2 apart = 0.45 * vec2(cos(seed * 1.1 + 0.9), sin(seed * 1.1 + 0.9)) + patternOrbit(0.06);
    float a = length(p - middle - apart);
    float b = length(p - middle + apart);
    float waver = 0.3 * sin(p.x * 2.3 + p.y * 1.4 + seed + sin(loop)) + 0.2 * sin(p.y * 3.7 - p.x * 1.8 + 1.3 * seed);
    float offset = (a - b) / 0.9 + u_patternB.x * waver;
    if (u_contour.x > 0.0) {
      // Zero from the reach on, so the inside of the picture stays as it is.
      vec2 follow = contourFollow(contourDistance(p));
      offset = offset * (1.0 - follow.x) + 3.6 * (follow.y - u_contour.x / 3.0);
    }
    return vec2(u_patternA.x * 0.5 * (a + b), u_patternA.y * offset);
  }

  float interferenceT(float linearT, vec2 uv) {
    float unitsPerPixel = 2.0 / min(u_resolution.x, u_resolution.y);
    vec2 p = (uv - 0.5) * u_resolution * unitsPerPixel;
    float e = max(0.004, unitsPerPixel);
    vec2 at = interferenceField(p);
    float slope = length(vec2(interferenceField(p + vec2(e, 0.0)).y, interferenceField(p + vec2(0.0, e)).y) - at.y) / e * unitsPerPixel;
    float perPixel = u_patternA.x * unitsPerPixel + 0.5 * slope;
    // One cycle moves one set by one line, which moves the bands by one band.
    float phase = u_patternSeedPhase.y;
    float broad = flowWave(at.y - phase, 1.0, slope);
    float rings = 0.5 * (flowWave(at.x + 0.5 * at.y - phase, 1.0, perPixel) + flowWave(at.x - 0.5 * at.y, 1.0, perPixel));
    // The sets cancel to 0.5 in the dark bands; scale so that both ends of the Ramp are reached.
    float fine = u_patternA.w;
    float tone = clamp((mix(broad, rings, fine) - 0.5 * fine) / (1.0 - 0.5 * fine), 0.0, 1.0);
    return mix(clamp(linearT, 0.0, 1.0), tone, u_patternA.z);
  }
#endif

#if KGG_PATTERN == 6
  // --- Folds ----------------------------------------------------------------
  // Waves of one length and many directions, summed with their exact slope.
  // u_patternA: folds per unit, flow size, contrast, coverage. u_patternB: shading, -, light direction.
  float foldsT(float linearT, vec2 uv) {
    vec2 p = (uv - 0.5) * u_resolution * 2.0 / min(u_resolution.x, u_resolution.y);
    vec2 q = patternPoint(p);
    vec2 s = p + 0.07 * vec2(sin(p.y * 3.1 + 1.0), sin(p.x * 2.7 + 2.0));
    float loop = 6.28318530718 * u_patternSeedPhase.y;
    float waves = 6.28318530718 * u_patternA.x;
    float turn = 0.9 * sin(q.x * 1.5 + q.y * 0.8 + 0.6) + 1.1 * cos(q.y * 1.7 - q.x * 0.6);
    // x: height, yz: slope over `waves`.
    vec3 surface = vec3(0.0);
    float power = 0.0;
    for (int i = 0; i < 20; i++) {
      float n = float(i);
      float angle = n * 0.157079632679;
      vec2 direction = vec2(cos(angle), sin(angle));
      float offset = fract(n * 0.618034 + 0.31 * n * n);
      float weight = exp(1.5 * cos(2.0 * (angle - turn)));
      float at = dot(s, direction) * waves + offset * 6.28318530718
        + u_patternSeedPhase.x * (1.3 + 3.1 * offset) + loop * (mod(n, 2.0) * 2.0 - 1.0);
      surface += weight * vec3(cos(at), -sin(at) * direction);
      power += weight * weight;
    }
    surface /= sqrt(power * 0.5);
    float edge = 0.0;
    if (u_contour.x > 0.0) {
      // Folds of the same width, parallel to the edge; one cycle moves them inwards by one.
      const float e = 0.012;
      float d = contourDistance(p);
      vec2 normal = (vec2(contourDistance(p + vec2(e, 0.0)), contourDistance(p + vec2(0.0, e))) - d) / e;
      float at = d * waves - 0.6 - loop;
      edge = contourFollow(d).x;
      surface = mix(surface, 2.0 * vec3(cos(at), -sin(at) * normal), edge);
    }
    float base = clamp(linearT, 0.0, 1.0);
    float broad = mix(base, flowBroad(p), 0.5);
    float threshold = mix(1.1, -1.1, broad) + 2.4 * (0.5 - u_patternA.w);
    // The edge is folded everywhere: a bare one has nearly the color of the background.
    threshold = mix(threshold, -0.3, edge);
    float fold = smoothstep(threshold - 1.1, threshold + 1.2, surface.x);
    float lit = -dot(surface.yz, u_patternB.zw);
    float tone = 0.03 + 0.32 * broad + fold * (0.2 + 0.45 * broad) + lit * 0.26 * u_patternB.x * fold;
    return mix(base, clamp(tone, 0.0, 1.0), u_patternA.z);
  }
#endif

#if KGG_PATTERN == 7
  // --- Light Veil -----------------------------------------------------------
  // A sheet seen edge-on: how densely a folded curve passes each point.
  // u_patternA: overlap, size, contrast, softness. u_patternB.xy: direction across the folds.
  float veilT(float linearT, vec2 uv) {
    vec2 p = (uv - 0.5) * u_resolution * 2.0 / min(u_resolution.x, u_resolution.y);
    float loop = 6.28318530718 * u_patternSeedPhase.y;
    vec2 q = patternPoint(p) * 1.75;
    q = vec2(dot(q, u_patternB.xy), dot(q, vec2(-u_patternB.y, u_patternB.x)));
    if (u_contour.x > 0.0) {
      // Across the folds becomes the distance, so they run along the edge.
      vec2 follow = contourFollow(contourDistance(p));
      q.x = q.x * (1.0 - follow.x) + 5.0 * (follow.y - u_contour.x / 3.0);
      q.y *= 1.0 - follow.x;
    }
    // The curve strays at most 0.58 * overlap from its start; steps cover that range.
    float reach = 0.25 + 0.6 * u_patternA.x;
    float stride = reach / 32.0;
    float narrow = max(mix(0.02, 0.2, u_patternA.w), stride);
    float density = 0.0;
    float tone = 0.0;
    float previous = 0.0;
    for (int i = 0; i < 65; i++) {
      float s = q.x - reach + stride * float(i);
      float x = s + u_patternA.x * (0.34 * sin(s * 3.1 + q.y * 0.9 + 0.7 * sin(loop))
        + 0.17 * sin(s * 6.3 - q.y * 1.7 + 1.0 + 0.6 * sin(loop + 1.0))
        + 0.07 * sin(s * 11.0 + q.y * 2.6 - 0.8 * cos(loop)));
      if (i > 0) {
        float width = max(abs(x - previous) * 1.25, narrow);
        float z = (q.x - x) / width;
        float here = exp(-z * z) * stride / width * 0.564;
        density += here;
        tone += here * sin(s * 1.5 + q.y * 0.6);
      }
      previous = x;
    }
    tone /= max(density, 0.001);
    float base = clamp(linearT, 0.0, 1.0);
    float layers = 1.0 - exp(-density * 0.5);
    return mix(base, clamp(0.85 * layers - 0.08 + 0.35 * base + 0.17 * tone, 0.0, 1.0), u_patternA.z);
  }
#endif

#if KGG_PATTERN == 8
  // --- Scales ---------------------------------------------------------------
  // u_patternA: ribs, size, contrast, shadow. u_patternB: sway, color variation.
  float patternBase(vec2 uv);

  float scalesT(float linearT, vec2 uv) {
    float unit = min(u_resolution.x, u_resolution.y) * 0.5;
    vec2 p = (uv - 0.5) * u_resolution / unit;
    float loop = 6.28318530718 * u_patternSeedPhase.y;
    vec2 q = patternPoint(p);
    vec2 bent = q * 5.0 + 1.3 * u_patternB.x * vec2(sin(q.y * 2.1 + loop), cos(q.x * 1.9 + 1.0 + loop));
    float pixel = 5.0 / (unit * u_patternA.y * 0.58);
    float edge = 0.0;
    float rim = 0.0;
    if (u_contour.x > 0.0) {
      vec2 follow = contourFollow(contourDistance(p));
      edge = follow.x;
      rim = 1.0 - 0.55 * follow.x / max(u_contour.x, 0.001);
    }
    // Front to back, each scale over the ones behind it: x the Ramp position, y the light,
    // zw the centre. The gradient is read once below, because the compiler would
    // otherwise repeat it for every scale.
    vec4 sum = vec4(0.0);
    float open = 1.0;
    for (int k = 0; k < 4; k++) {
      float row = ceil(bent.y * 2.0) - float(k);
      float offset = 0.5 * mod(row, 2.0);
      vec2 cell = vec2(floor(bent.x - offset + 0.5), row);
      vec2 center = vec2(cell.x + offset, row * 0.5 + 0.58);
      vec2 d = (bent - center) * vec2(1.0, 0.86);
      float r = length(d) / 0.58;
      float cover = k == 3 ? 1.0 : clamp((1.0 - r) / pixel + 0.5, 0.0, 1.0);
      if (cover <= 0.0) continue;
      r = min(r, 1.0);
      float rib = 0.5 + 0.5 * cos(atan(d.x, -d.y) * 26.0);
      float t = 0.36 * (1.0 - r) + 0.12 * u_patternA.x * (rib - 0.5) * r
        + 0.5 * u_patternB.y * (patternHash(cell + 91.0) - 0.5) - 0.02;
      float light = (0.7 + 0.3 * smoothstep(1.0, 0.86, r)) * (1.0 - 0.45 * smoothstep(0.1, 0.42, d.y))
        * (1.0 - 0.18 * u_patternA.x * rib * smoothstep(0.55, 1.0, r));
      sum += open * cover * vec4(t, light, center - bent);
      open *= 1.0 - cover;
      if (open <= 0.0) break;
    }
    // One color per scale: the gradient at its centre.
    vec2 own = p + sum.zw * u_patternA.y / 5.0;
    float base = mix(clamp(patternBase(own * unit / u_resolution + 0.5), 0.0, 1.0), rim, edge);
    patternShade = mix(1.0, sum.y, u_patternA.w * u_patternA.z);
    return mix(clamp(linearT, 0.0, 1.0), clamp(base * 0.68 + sum.x, 0.0, 1.0), u_patternA.z);
  }
#endif

#if KGG_PATTERN == 9
  // --- Quasicrystal ---------------------------------------------------------
  // u_patternA: wave directions, size, contrast, rings.
  float quasicrystalT(float linearT, vec2 uv) {
    vec2 p = (uv - 0.5) * u_resolution * 2.0 / min(u_resolution.x, u_resolution.y);
    vec2 q = patternPoint(p) + vec2(0.23, -0.15);
    float loop = 6.28318530718 * u_patternSeedPhase.y;
    float sum = 0.0;
    for (int i = 0; i < 12; i++) {
      if (float(i) >= u_patternA.x) break;
      float angle = float(i) * 3.14159265359 / u_patternA.x;
      sum += cos(dot(q, vec2(cos(angle), sin(angle))) * 19.0 + loop);
    }
    // The same spread of values for any number of directions.
    float phase = sum * sqrt(7.0 / u_patternA.x) * mix(0.35, 1.6, u_patternA.w);
    float base = clamp(linearT, 0.0, 1.0);
    if (u_contour.x > 0.0) {
      float d = contourDistance(p);
      phase = mix(phase, 1.2 - d * 19.0 / u_patternA.y - loop, contourFollow(d).x);
    }
    return mix(base, clamp((0.5 + 0.5 * sin(phase + 1.6 * (base - 0.5))) * 0.72 + 0.28 * base, 0.0, 1.0), u_patternA.z);
  }
#endif

#if KGG_PATTERN == 10
  // --- Misregistration ------------------------------------------------------
  // u_patternA: dots per unit, 1, strength, plate shift. u_patternB: uneven ink, paper, grain.
  // One plate: the dots grow with the coverage and have their own angle.
  float printPlate(vec2 p, float angle, float coverage, float pixel) {
    vec2 q = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * p * u_patternA.x;
    float amount = clamp(coverage, 0.0, 1.0);
    float soft = max(0.05, pixel);
    float dotInk = smoothstep(soft, -soft, length(fract(q) - 0.5) - sqrt(amount) * 0.74 + 0.035);
    // Dots finer than the pixels become an even tint.
    return mix(dotInk, amount, smoothstep(0.35, 0.7, pixel));
  }

  // Where the second plate reads the picture; the third reads it on the other side.
  vec2 printShift() {
    return u_patternA.w * vec2(0.06, 0.037) * min(u_resolution.x, u_resolution.y) * 0.5 / u_resolution;
  }

  float printDarkness(vec3 color) {
    return 1.0 - dot(clamp(color, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722));
  }

  vec3 patternFinish(vec3 color, vec2 beside, vec2 uv) {
    if (u_patternA.z <= 0.0) return color;
    float unit = min(u_resolution.x, u_resolution.y) * 0.5;
    vec2 p = (uv - 0.5) * u_resolution / unit;
    vec2 q = patternPoint(p);
    vec2 shift = u_patternA.w * vec2(0.06, 0.037);
    vec3 dark = vec3(printDarkness(color), beside);
    vec3 even = vec3(dark.x * dark.x, 1.0 - abs(dark.y * 2.0 - 1.0), 1.0 - dark.z);
    vec3 uneven = vec3(flowBroad(p), flowBroad(p.yx * 1.2 + 1.4), flowBroad(-p * 1.1 + 0.6));
    vec3 coverage = mix(even, uneven * uneven * (0.35 + 0.9 * even), u_patternB.x);
    if (u_contour.x > 0.0) coverage.x = mix(coverage.x, 1.0, 0.85 * contourFollow(contourDistance(p)).x);
    float pixel = u_patternA.x / unit;
    vec3 print = mix(vec3(1.0), vec3(0.96, 0.94, 0.89), u_patternB.y);
    print *= mix(vec3(1.0), texture2D(u_gradientRamp, vec2(0.25, 0.5)).rgb, printPlate(p, 0.26, coverage.x, pixel));
    print *= mix(vec3(1.0), texture2D(u_gradientRamp, vec2(0.5, 0.5)).rgb, printPlate(p + shift, 1.31, coverage.y * 0.95, pixel));
    print *= mix(vec3(1.0), texture2D(u_gradientRamp, vec2(0.75, 0.5)).rgb, printPlate(p - shift, 0.785, coverage.z * 0.7, pixel));
    print *= 1.0 - 0.12 * u_patternB.z * patternHash(floor(q * 170.0));
    return mix(color, print, u_patternA.z);
  }
#endif

#if KGG_PATTERN == 11
  // --- Thin Film ------------------------------------------------------------
  // u_patternA: thickness (nm), size, strength, range (nm). u_patternB: iridescence, gloss.
  float filmHeight(vec2 q) {
    vec2 orbit = patternOrbit(0.12);
    vec2 w = vec2(patternFbm(q * 0.8 + orbit), patternFbm(q * 0.8 + 5.0 - orbit));
    return patternFbm(q * 0.7 + w * 1.5) + 0.18 * sin(q.y);
  }

  vec3 patternFinish(vec3 color, vec2 beside, vec2 uv) {
    if (u_patternA.z <= 0.0) return color;
    vec2 p = (uv - 0.5) * u_resolution * 2.0 / min(u_resolution.x, u_resolution.y);
    vec2 q = patternPoint(p);
    const float e = 0.01;
    // In a loop, so the compiler expands the noise once.
    vec3 heights = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      vec3 at = vec3(i == 0, i == 1, i == 2);
      heights += at * filmHeight(q + e * at.yz);
    }
    float h = heights.x;
    vec2 slope = (heights.yz - h) / e;
    float edge = u_contour.x > 0.0 ? contourFollow(contourDistance(p)).x : 0.0;
    // Optical path: twice the thickness times the refractive index of soap water.
    float path = max(u_patternA.x + u_patternA.w * h + 500.0 * edge, 0.0) * 2.66;
    vec3 film = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      film += 0.5 - 0.5 * cos(6.28318530718 * path / (vec3(612.0, 549.0, 465.0) + (float(i) - 2.0) * 14.0));
    }
    film /= 5.0;
    float lit = max(dot(normalize(vec3(-slope * 0.55, 1.0)), vec3(-0.40558, 0.50698, 0.76047)), 0.0);
    vec3 coated = color * (0.3 + 0.45 * lit) + u_patternB.x * film * (0.18 + 0.42 * color) + 0.5 * u_patternB.y * pow(lit, 40.0);
    return mix(color, clamp(coated, 0.0, 1.0), u_patternA.z);
  }
#endif

#endif

  float computeGradientBase(vec2 uv) {
    if (u_gradientType == 0) {
      // Linear: UVをanchor0→anchor1の線に射影
      vec2 d = u_gradAnchor1 - u_gradAnchor0;
      float len2 = dot(d, d);
      if (len2 < 0.00001) return 0.0;
      return dot(uv - u_gradAnchor0, d) / len2;
    } else if (u_gradientType == 1) {
      // Radial: ピクセル空間で計算して縦横比に関わらず正円を保証
      vec2 c = (uv - u_gradAnchor0) * u_resolution;
      vec2 refVec = (u_gradAnchor1 - u_gradAnchor0) * u_resolution;
      return length(c) / max(length(refVec), 0.001);
    } else if (u_gradientType == 2) {
      // 4-color: 4アンカーへの逆距離重み付けブレンド
      float w0 = 1.0 / max(dot(uv - u_gradAnchor0, uv - u_gradAnchor0), 0.0001);
      float w1 = 1.0 / max(dot(uv - u_gradAnchor1, uv - u_gradAnchor1), 0.0001);
      float w2 = 1.0 / max(dot(uv - u_gradAnchor2, uv - u_gradAnchor2), 0.0001);
      float w3 = 1.0 / max(dot(uv - u_gradAnchor3, uv - u_gradAnchor3), 0.0001);
      float totalW = w0 + w1 + w2 + w3;
      // anchor0=t0, anchor1=t1/3, anchor2=t2/3, anchor3=t1
      return (w1 * (1.0/3.0) + w2 * (2.0/3.0) + w3) / totalW;
    } else if (u_gradientType == 3) {
      // Diamond: anchor0中心、anchor0→anchor1の方向が頂点方向、L1距離を半径
      vec2 ref = u_gradAnchor1 - u_gradAnchor0;
      float refLen = length(ref);
      if (refLen < 0.00001) return 0.0;
      vec2 refN = ref / refLen;
      vec2 c = uv - u_gradAnchor0;
      // anchor0→anchor1方向を(1,0)に揃える回転
      vec2 cRot = vec2(dot(c, refN), dot(c, vec2(-refN.y, refN.x)));
      float radius = refLen;
      return (abs(cRot.x) + abs(cRot.y)) / max(radius, 0.001);
    } else if (u_gradientType == 4) {
      // Angle (conical): anchor0中心、anchor1方向を開始角
      vec2 ref = u_gradAnchor1 - u_gradAnchor0;
      float startAngle = atan(ref.y, ref.x);
      vec2 c = uv - u_gradAnchor0;
      if (dot(c, c) < 0.00001) return 0.0;
      return fract((atan(c.y, c.x) - startAngle) / 6.28318530718 + 0.5);
    } else if (u_gradientType == 5) {
      // Bezier: A/Bアンカー間の三次ベジェ曲線をグラデーション軸として使う
      return computeBezierGradientBase(uv);
    }
    return 0.0;
  }

#if KGG_PATTERN > 0
  // Mesh, Freeform and pictures have no Ramp position. There the pattern moves
  // the picture vertically, as if a linear gradient chose the row to show.
  bool patternMovesPicture() {
    return u_gradientType == 6 || u_gradientType == 7 || (u_sourceImageEnabled && !u_imageGradientEnabled);
  }

  float patternBase(vec2 uv) {
    return patternMovesPicture() ? uv.y : computeGradientBase(uv);
  }

  float patternT(vec2 uv) {
    float linearT = patternBase(uv);
#if KGG_PATTERN == 1
    return flowLinesT(linearT, uv);
#elif KGG_PATTERN == 2
    return agateT(linearT, uv);
#elif KGG_PATTERN == 3
    return strataT(linearT, uv);
#elif KGG_PATTERN == 4
    return reactionDiffusionT(linearT, uv);
#elif KGG_PATTERN == 5
    return interferenceT(linearT, uv);
#elif KGG_PATTERN == 6
    return foldsT(linearT, uv);
#elif KGG_PATTERN == 7
    return veilT(linearT, uv);
#elif KGG_PATTERN == 8
    return scalesT(linearT, uv);
#elif KGG_PATTERN == 9
    return quasicrystalT(linearT, uv);
#else
    return linearT;
#endif
  }
#endif

  float computeGradientT(vec2 sampleUV) {
#if KGG_PATTERN > 0
    if (!patternMovesPicture()) return clamp(patternT(sampleUV), 0.0, 1.0);
#endif
    return clamp(computeGradientBase(sampleUV), 0.0, 1.0);
  }

  uniform vec4 u_freePoints[60];
  uniform int u_freeCount;

  vec4 sampleFreeform(vec2 uv) {
    vec4 sum = vec4(0.0);
    float total = 0.0;
    for (int i = 0; i < 12; ++i) {
      if (i >= u_freeCount) break;
      vec4 p = u_freePoints[i*5];
      vec4 color = u_freePoints[i*5+1];
      vec4 h = u_freePoints[i*5+2];
      vec4 v = u_freePoints[i*5+3];
      vec2 d = (uv - p.xy) * vec2(u_resolution.x, -u_resolution.y);
      float dist = dot(d,d);
      vec4 proj = max(vec4(dot(d,h.xy),dot(d,h.zw),dot(d,v.xy),dot(d,v.zw)),0.0);
      float radius = p.z * min(u_resolution.x,u_resolution.y);
      float q = dist / (radius*radius*(0.08+0.92*dot(proj,proj)/max(dist,1e-8)));
      float spreadBase = 0.04 + u_freePoints[i*5+4].x * 0.6;
      float falloff = spreadBase + q;
      float weight = p.w / (falloff*falloff);
      float blendMode = u_freePoints[i*5+4].y;
      if (blendMode == 1.0) weight = max(weight * 1e-5, p.w * exp(-q/spreadBase) / (spreadBase*spreadBase));
      if (blendMode == 2.0) weight *= max(1e-5, (spreadBase / falloff) * (spreadBase / falloff));
      sum += vec4(color.rgb,1.0) * color.a * weight;
      total += weight;
    }
    return vec4(sum.rgb/max(sum.a,1e-20),sum.a/max(total,1e-20));
  }

  vec4 sampleMeshGradient(vec2 sampleUV) {
    if (u_gradientType == 7) return sampleFreeform(sampleUV);
    return texture2D(u_meshGradient, clamp(sampleUV, 0.0, 1.0));
  }

  float applyRampRepeatT(float t);

  vec4 sampleStandardGradient(vec2 sampleUV) {
    float t = applyRampRepeatT(computeGradientT(sampleUV));
    vec4 color = texture2D(u_gradientRamp, vec2(t, 0.5));
    return vec4(color.rgb * patternShade, color.a);
  }

  vec4 sampleGradientColor(vec2 sampleUV) {
    if (u_gradientType == 7) return sampleFreeform(sampleUV);
    if (u_gradientType == 6) return sampleMeshGradient(sampleUV);
    return sampleStandardGradient(sampleUV);
  }

#if KGG_PATTERN == 10
  float imageGradientT(vec2 imageUV);

  // Darkness of the picture where the second and third plates read it.
  vec2 patternBeside(vec2 uv) {
    vec2 shift = printShift();
    if (u_gradientType == 6 && !u_imageGradientEnabled) {
      return vec2(printDarkness(sampleMeshGradient(uv + shift).rgb), printDarkness(sampleMeshGradient(uv - shift).rgb));
    }
    // The gradient is evaluated in a loop without texture reads: Direct3D unrolls
    // a loop that has them, and compiling two copies takes 20 seconds longer.
    vec2 t = vec2(0.0);
    vec2 beside = vec2(0.0);
    for (int i = 0; i < 2; i++) {
      vec2 at = vec2(i == 0, i == 1);
      vec2 place = uv + (at.x - at.y) * shift;
      if (u_gradientType == 7) beside += at * printDarkness(sampleFreeform(place).rgb);
      else t += at * clamp(computeGradientBase(place), 0.0, 1.0);
    }
    if (u_imageGradientEnabled) t = vec2(imageGradientT(uv + shift), imageGradientT(uv - shift));
    else if (u_gradientType == 7) return beside;
    return vec2(
      printDarkness(texture2D(u_gradientRamp, vec2(applyRampRepeatT(t.x), 0.5)).rgb),
      printDarkness(texture2D(u_gradientRamp, vec2(applyRampRepeatT(t.y), 0.5)).rgb)
    );
  }
#elif KGG_PATTERN == 11
  vec2 patternBeside(vec2 uv) {
    return vec2(0.0);
  }
#endif

#if !defined(KGG_BOOTSTRAP)
  vec2 applyCurlNoiseUV(vec2 uv, float evo, float curlTime) {
      float dt = u_noiseAmount / max(float(u_curlSteps), 1.0);
      vec3 seedOffset = vec3(u_curlSeed, u_curlSeed * 1.37, u_curlSeed * 0.71);
      for (int s = 0; s < 8; s++) {
        if (s >= u_curlSteps) break;
        vec3 p = vec3(uv * u_noiseScale + evo * u_animDir, curlTime) + seedOffset;
        float eps = max(u_curlEps, 0.0001);
        float phi_r = fbm3D(p + vec3( eps, 0.0, 0.0), u_noiseOctaves);
        float phi_l = fbm3D(p + vec3(-eps, 0.0, 0.0), u_noiseOctaves);
        float phi_u = fbm3D(p + vec3(0.0,  eps, 0.0), u_noiseOctaves);
        float phi_d = fbm3D(p + vec3(0.0, -eps, 0.0), u_noiseOctaves);
        vec2 curlVec = vec2(phi_u - phi_d, -(phi_r - phi_l)) / (2.0 * eps);
        uv -= curlVec * dt;
      }
      return uv;
  }

  vec2 applyFastCurlNoiseUV(vec2 uv, float evo) {
      float dt = u_noiseAmount / max(float(u_curlSteps), 1.0);
      for (int s = 0; s < 8; s++) {
        if (s >= u_curlSteps) break;
        uv -= fastCurlField(uv, u_noiseScale, evo, u_noiseOctaves) * dt;
      }
      return uv;
  }
#endif

  vec2 applyNoiseUV(vec2 uv) {
#if defined(KGG_BOOTSTRAP)
    return uv;
#else
    if (!u_noiseEnabled) return uv;
    float evo = u_noiseEvolution + u_time;
#if KGG_NOISE_VARIANT < 0 || KGG_NOISE_VARIANT == 3
    if (KGG_NOISE_TYPE == 3) {
      vec2 current = applyCurlNoiseUV(uv, evo, u_time * u_curlSpeed);
      float blend = loopBlendWeight();
      if (blend <= 0.0001) return current;
      vec2 wrapped = applyCurlNoiseUV(uv, evo - u_noiseLoopPeriod, (u_time - u_noiseLoopPeriod) * u_curlSpeed);
      return mix(current, wrapped, blend);
    }
#endif
#if KGG_NOISE_VARIANT < 0 || KGG_NOISE_VARIANT == 8
    if (KGG_NOISE_TYPE == 8) {
      return applyFastCurlNoiseUV(uv, evo);
    }
#endif
    if ((KGG_NOISE_TYPE == CAUSTICS_NOISE_TYPE && u_noiseAmount == 0.0)
      || (KGG_NOISE_TYPE == PHASOR_NOISE_TYPE && (u_noiseAmount == 0.0 || u_phasorWarpStrength == 0.0))
      || (KGG_NOISE_TYPE == CHLADNI_NOISE_TYPE && (u_noiseAmount == 0.0 || u_chladniWarpStrength == 0.0))) {
      return uv;
    }
    vec2 offset = noiseDisplace(uv, u_noiseScale, evo, KGG_NOISE_TYPE, u_noiseOctaves);
    return uv + offset * u_noiseAmount;
#endif
  }

  float slitHash(float n) {
    return fract(sin(n * 127.1 + 311.7) * 43758.5453);
  }

  vec2 snapSlitUVToCanvasPixel(vec2 sampleUV) {
    if (!u_slitPixelPerfect) return sampleUV;
    return (floor(sampleUV * u_resolution) + 0.5) / u_resolution;
  }

  vec2 snapSlitOffsetToCanvasPixel(vec2 offsetUV) {
    if (!u_slitPixelPerfect) return offsetUV;
    return floor(offsetUV * u_resolution + 0.5) / u_resolution;
  }

  float regularPolygonCoord(vec2 p) {
    float sides = max(float(u_slitPolygonSides), 3.0);
    float sector = 6.28318530718 / sides;
    float localAngle = abs(mod(atan(p.y, p.x) + u_slitAngle + sector * 0.5, sector) - sector * 0.5);
    return length(p) * cos(localAngle) / max(cos(3.14159265359 / sides), 0.001);
  }

  // 実座標へ戻す: Variance で歪めたスリット座標 warped から、元のスリット座標を求める（ニュートン法）。
  // バーの形を歪み補正前の実ピクセルで測るために使う。
  float slitUnwarpCoord(float target, float sw) {
    if (u_slitVariance <= 0.0) return target;
    float x = target;
    for (int i = 0; i < 6; i++) {
      float phase = x / (sw * 4.0) * 6.2832 + u_slitParams.y * 37.4;
      float fx = x + sin(phase) * u_slitVariance * sw - target;
      float dfx = max(1.0 + cos(phase) * u_slitVariance * 1.5708, 0.2);
      x -= fx / dfx;
    }
    return x;
  }

  // バー端のコーナー（Round=円弧 / Bevel=45度の面取り）までの符号付き距離（px、正=バーの外側）。
  // a=帯の側縁までの距離、b=バー端までの距離、r=コーナー半径。
  float slitBarCapDist(float a, float b, float r) {
    if (a >= r || b >= r) return -b;
    vec2 q = vec2(r - a, r - b);
    return u_slitEdge.z > 0.5 ? (q.x + q.y - r) * 0.70710678 : length(q) - r;
  }

  // 帯 idx 上で k 番目のバーが始まる帯方向の位置。長さ len の格子を amp の割合でずらす。
  // 模様は cells 本のバーごとに繰り返す（アニメーションで1周期ぶん流すとループが継ぎ目なくつながる）。
  float slitBarCut(float k, float idx, float len, float amp, float phase, float cells) {
    return (k + phase + (slitHash(idx * 1.37 + mod(k, cells) * 5.31 + u_slitParams.y * 53.1 + 4.2) - 0.5) * amp) * len;
  }

  // バーのずらし係数。Loop でも PingPong でも滑らかな周期関数にする。
  // 鋸歯（fract）だとバーごとに色が急に跳び、複数のバーが並ぶとちらつくため。
  float slitBarFactor(float h) {
    return u_slitAnimEnabled ? sin((h + u_slitAnimTime) * 6.28318530718) : (h * 2.0 - 1.0);
  }

  // k 番目のバーの (カバレッジ, ずらし係数, 重なり順)。端は隣のバーの上へ半径 r だけはみ出す。
  // カバレッジは 0/1 の二値。ずらし係数を境界で混ぜると、離れた位置の色を拾った線がちらつくため。
  vec3 slitBarLayer(float k, float idx, float len, float amp, float phase, float cells, float a, float r, float t) {
    float side = u_slitEdge.y;
    float key = mod(k, cells);
    float pick = slitHash(idx * 2.7 + key * 3.3 + u_slitParams.y * 11.1 + 1.7);
    bool capLow = side > 3.5 ? pick < 0.5 : mod(side, 2.0) > 0.5;
    bool capHigh = side > 3.5 ? pick >= 0.5 : side > 1.5;
    float z = side < 1.5 ? k : (side < 2.5 ? -k : slitHash(idx * 4.1 + key * 1.9 + u_slitParams.y * 7.7 + 5.3));
    float lo = slitBarCut(k, idx, len, amp, phase, cells);
    float hi = slitBarCut(k + 1.0, idx, len, amp, phase, cells);
    float dLow = capLow ? slitBarCapDist(a, t - (lo - r), r) : lo - t;
    float dHigh = capHigh ? slitBarCapDist(a, (hi + r) - t, r) : t - hi;
    float h = slitHash(idx + u_slitParams.y * 91.7 + key * 7.13);
    return vec3(step(max(dLow, dHigh), 0.0), slitBarFactor(h), z);
  }

  // Linear の帯を帯方向に複数の角丸／面取りバーへ分け、その位置の画素に重なるバーのずらし係数を返す。
  // slitCoord=歪み補正前のスリット座標、band=(index, 左端, 右端)、t=キャンバス中心からの帯方向の位置、span=キャンバスの帯方向の長さ。
  float slitBarShift(float slitCoord, vec3 band, float t, float span, float sw) {
    float len = max(u_slitEdgeBar.x * span, 4.0);
    float amp = u_slitEdgeBar.y * 0.8;
    float cells = max(u_slitEdgeBar.z, 1.0);
    // 帯ごとの速度の倍率。Loop は模様の周期の整数倍でないとループが閉じないので整数に丸める。
    float speed = 1.0 + slitHash(band.x * 5.77 + u_slitParams.y * 3.3 + 2.9) * 3.0 * u_slitEdgeBar.w;
    float travel = u_slitAnimEnabled ? (u_slitAnimMode == 1 ? sin(u_slitAnimTime * 6.28318530718) * len * speed : u_slitAnimTime * cells * len * floor(speed)) : 0.0;
    float tt = t - travel;
    float idx = band.x;
    float phase = slitHash(idx * 2.11 + u_slitParams.y * 17.3 + 9.5);
    float xl = slitUnwarpCoord(band.y, sw);
    float xr = slitUnwarpCoord(band.z, sw);
    float a = max(min(slitCoord - xl, xr - slitCoord), 0.0);
    float r = min(u_slitEdge.x, min((xr - xl) * 0.5, 0.5 * len * (1.0 - amp)));
    float k0 = floor(tt / len - phase + 0.5);
    if (tt < slitBarCut(k0, idx, len, amp, phase, cells)) k0 -= 1.0;
    else if (tt >= slitBarCut(k0 + 1.0, idx, len, amp, phase, cells)) k0 += 1.0;
    vec3 la = slitBarLayer(k0 - 1.0, idx, len, amp, phase, cells, a, r, tt);
    vec3 lb = slitBarLayer(k0, idx, len, amp, phase, cells, a, r, tt);
    vec3 lc = slitBarLayer(k0 + 1.0, idx, len, amp, phase, cells, a, r, tt);
    float shift = lb.y;
    vec3 tmp;
    if (la.z > lb.z) { tmp = la; la = lb; lb = tmp; }
    if (lb.z > lc.z) { tmp = lb; lb = lc; lc = tmp; }
    if (la.z > lb.z) { tmp = la; la = lb; lb = tmp; }
    shift = mix(shift, la.y, la.x);
    shift = mix(shift, lb.y, lb.x);
    shift = mix(shift, lc.y, lc.x);
    return shift;
  }

  float slitWaveShape(float t) {
    float p = fract(t);
    if (u_slitWaveType == 1) {
      return p * 2.0 - 1.0;
    }
    if (u_slitWaveType == 2) {
      float x = p * 2.0 - 1.0;
      return sqrt(max(1.0 - x * x, 0.0)) * 2.0 - 1.0;
    }
    return sin(p * 6.28318530718);
  }

  vec2 applyWaveSlitUV(vec2 uv, vec2 globalCoord, float sw) {
    vec2 dir = vec2(cos(u_slitAngle), sin(u_slitAngle));
    vec2 waveAxis = vec2(-dir.y, dir.x);
    float coord = dot(globalCoord, waveAxis) + u_slitParams.x;
    float bandIdx = floor(coord / max(sw, 1.0));
    float localPhase = fract(coord / max(sw, 1.0));
    float phase = (bandIdx + localPhase) + u_slitParams.y * 0.137;
    if (u_slitAnimEnabled) {
      phase += u_slitAnimTime;
    }
    float bandGate = smoothstep(0.0, 0.08, localPhase) * (1.0 - smoothstep(0.92, 1.0, localPhase));
    float offsetPx = slitWaveShape(phase) * u_slitWaveHeight * bandGate;
    vec2 offsetUV = dir * offsetPx / u_resolution;
    return snapSlitUVToCanvasPixel(uv + offsetUV);
  }

  vec4 sampleSourceImageRaw(vec2 sampleUV) {
    vec2 suv = clamp(sampleUV, 0.0, 1.0);
    return texture2D(u_sourceImage, vec2(suv.x, 1.0 - suv.y));
  }

  vec4 sampleImageGradient(vec2 sampleUV) {
    float imageAspect = u_imageGradientSize.x / max(u_imageGradientSize.y, 1.0);
    float outputAspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 coverUv = sampleUV;
    if (imageAspect > outputAspect) {
      coverUv.x = 0.5 + (sampleUV.x - 0.5) * outputAspect / imageAspect;
    } else {
      coverUv.y = 0.5 + (sampleUV.y - 0.5) * imageAspect / outputAspect;
    }
    return texture2D(u_imageGradient, vec2(clamp(coverUv.x, 0.0, 1.0), 1.0 - clamp(coverUv.y, 0.0, 1.0)));
  }

  float imageGradientT(vec2 sampleUV) {
    vec3 rgb = clamp(sampleImageGradient(sampleUV).rgb, 0.0, 1.0);
    if (u_imageGradientChannel == 1) return rgb.r;
    if (u_imageGradientChannel == 2) return rgb.g;
    if (u_imageGradientChannel == 3) return rgb.b;
    return dot(rgb, vec3(0.299, 0.587, 0.114));
  }

  vec4 applyImageMask(vec4 color, vec2 globalCoord) {
    if (!u_imageMaskEnabled) return color;
    vec2 maskUv = clamp(globalCoord / u_resolution, 0.0, 1.0);
    float maskAlpha = texture2D(u_imageMask, vec2(maskUv.x, 1.0 - maskUv.y)).a;
    return vec4(color.rgb, color.a * maskAlpha);
  }

  float diffuseHash01(vec2 p) {
    return diffuseHash(p).x * 0.5 + 0.5;
  }

  vec3 diffuseRgbToHsv(vec3 c) {
    vec4 k = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, k.wz), vec4(c.gb, k.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(d < 0.00001 ? 0.0 : abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
  }

  float diffuseAdaptiveInput(vec3 rgb) {
    vec3 hsv = diffuseRgbToHsv(clamp(rgb, 0.0, 1.0));
    if (u_diffuseAdaptiveChannel == 1) return hsv.x;
    if (u_diffuseAdaptiveChannel == 2) return hsv.y;
    return dot(clamp(rgb, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
  }

  float diffuseCurveValue(float inputValue, bool grainCurve) {
    vec4 curve = texture2D(u_diffuseCurve, vec2(clamp(inputValue, 0.0, 1.0), 0.5));
    return grainCurve ? curve.g : curve.r;
  }

  float diffuseCellSize(float inputValue) {
    float baseSize = max(u_diffuseGrain, 0.01);
    if (!u_diffuseGrainAdaptiveEnabled) return baseSize;
    float response = diffuseCurveValue(inputValue, true);
    float scale = mix(1.0, mix(0.55, 1.55, response), clamp(u_diffuseGrainAdaptiveAmount, 0.0, 1.0));
    return max(baseSize * scale, 0.01);
  }

  vec2 diffuseCellFraction(vec2 coord, float cellSize) {
    float baseSize = max(u_diffuseGrain, 0.01);
    vec2 baseCellCenter = (floor(coord / baseSize) + 0.5) * baseSize;
    return clamp((coord - baseCellCenter) / max(baseSize, 0.01) + 0.5, 0.0, 1.0);
  }

  // Center of the base grid cell that contains coord. ASCII samples its source
  // color here so every pixel of a cell picks the same glyph.
  vec2 diffuseBaseCellCenter(vec2 coord) {
    float baseSize = max(u_diffuseGrain, 0.01);
    return (floor(coord / baseSize) + 0.5) * baseSize;
  }

  float diffuseCellSizeAtCoord(vec2 coord, vec3 fallbackColor) {
    float baseSize = max(u_diffuseGrain, 0.01);
    if (!u_diffuseGrainAdaptiveEnabled) return baseSize;
    vec2 baseCellCenter = (floor(coord / baseSize) + 0.5) * baseSize;
    vec2 centerUv = clamp(baseCellCenter / max(u_resolution, vec2(1.0)), 0.0, 1.0);
    vec3 representativeColor = fallbackColor;
    if (u_imageGradientEnabled) {
      representativeColor = sampleImageGradient(centerUv).rgb;
    } else if (u_sourceImageEnabled) {
      representativeColor = sampleSourceImageRaw(centerUv).rgb;
    } else {
      representativeColor = sampleGradientColor(centerUv).rgb;
    }
    return diffuseCellSize(diffuseAdaptiveInput(representativeColor));
  }

  vec3 diffusePatternBackground(vec3 cellColor) {
    return u_diffuseBackgroundColor;
  }

  float diffuseShapeMask(vec2 cellFraction, float radius) {
    vec2 centered = cellFraction - 0.5;
    float edge = 0.035;
    if (u_diffuseHalftoneShape == 1) {
      float distanceToEdge = max(abs(centered.x), abs(centered.y));
      return 1.0 - smoothstep(radius, radius + edge, distanceToEdge);
    }
    return 1.0 - smoothstep(radius, radius + edge, length(centered));
  }

  vec3 applyDiffuseHalftone(vec3 cellColor, vec2 coord, float cellSize) {
    float luminance = dot(clamp(cellColor, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
    float radius = 0.5 * clamp(u_diffuseHalftoneSize, 0.05, 1.0) * sqrt(clamp(luminance, 0.0, 1.0));
    float mask = diffuseShapeMask(diffuseCellFraction(coord, cellSize), radius);
    vec3 patternColor = mix(diffusePatternBackground(cellColor), cellColor, mask);
    float amount = u_diffuseAdaptiveEnabled
      ? diffuseCurveValue(diffuseAdaptiveInput(cellColor), false)
      : 1.0;
    return mix(cellColor, patternColor, amount);
  }

  vec3 applyDiffuseAscii(vec3 cellColor, vec2 coord, float cellSize) {
    float luminance = dot(clamp(cellColor, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
    float glyphIndex = floor(clamp(luminance, 0.0, 1.0) * max(u_diffuseAsciiCount - 1.0, 0.0) + 0.5);
    float column = mod(glyphIndex, max(u_diffuseAsciiColumns, 1.0));
    float row = floor(glyphIndex / max(u_diffuseAsciiColumns, 1.0));
    // The cell fraction is already clamped to [0, 1], and cellColor is sampled
    // at the base cell center by the caller, so one cell always shows one whole
    // glyph. A nonzero rotation spins the glyph around the cell center before
    // sampling; the fraction is shrunk by |cos|+|sin| so the rotated glyph
    // square still fits inside the cell instead of being cut at the cell edge.
    vec2 local = diffuseCellFraction(coord, cellSize) - 0.5;
    if (abs(u_diffuseAsciiRotation) > 0.0001) {
      float cosR = cos(u_diffuseAsciiRotation);
      float sinR = sin(u_diffuseAsciiRotation);
      local *= abs(cosR) + abs(sinR);
      local = vec2(local.x * cosR + local.y * sinR, -local.x * sinR + local.y * cosR);
    }
    local += 0.5;
    float insideGlyphCell = step(0.0, local.x) * step(local.x, 1.0) * step(0.0, local.y) * step(local.y, 1.0);
    // gl_FragCoord has an upward Y axis, whereas the atlas keeps the canvas row
    // order (row 0 at the top), so the vertical coordinate is mirrored here.
    vec2 atlasUv = vec2((column + local.x) / max(u_diffuseAsciiColumns, 1.0), (row + 1.0 - local.y) / max(u_diffuseAsciiRows, 1.0));
    // Canvas text is white in RGB; sampling red keeps the mask visible even
    // on browsers that premultiply the transparent atlas alpha during upload.
    float glyph = texture2D(u_diffuseAsciiAtlas, atlasUv).r * insideGlyphCell;
    vec3 patternColor = mix(diffusePatternBackground(cellColor), cellColor, glyph);
    float amount = u_diffuseAdaptiveEnabled
      ? diffuseCurveValue(diffuseAdaptiveInput(cellColor), false)
      : 1.0;
    return mix(cellColor, patternColor, amount);
  }

  float patternDither8x8(vec2 p) {
    vec2 m = mod(p, 8.0);
    float x = m.x;
    float y = m.y;
    float rank = 0.0;
    if (y < 1.0) {
      if (x < 1.0) rank = 0.0;
      else if (x < 2.0) rank = 48.0;
      else if (x < 3.0) rank = 12.0;
      else if (x < 4.0) rank = 60.0;
      else if (x < 5.0) rank = 3.0;
      else if (x < 6.0) rank = 51.0;
      else if (x < 7.0) rank = 15.0;
      else rank = 63.0;
    } else if (y < 2.0) {
      if (x < 1.0) rank = 32.0;
      else if (x < 2.0) rank = 16.0;
      else if (x < 3.0) rank = 44.0;
      else if (x < 4.0) rank = 28.0;
      else if (x < 5.0) rank = 35.0;
      else if (x < 6.0) rank = 19.0;
      else if (x < 7.0) rank = 47.0;
      else rank = 31.0;
    } else if (y < 3.0) {
      if (x < 1.0) rank = 8.0;
      else if (x < 2.0) rank = 56.0;
      else if (x < 3.0) rank = 4.0;
      else if (x < 4.0) rank = 52.0;
      else if (x < 5.0) rank = 11.0;
      else if (x < 6.0) rank = 59.0;
      else if (x < 7.0) rank = 7.0;
      else rank = 55.0;
    } else if (y < 4.0) {
      if (x < 1.0) rank = 40.0;
      else if (x < 2.0) rank = 24.0;
      else if (x < 3.0) rank = 36.0;
      else if (x < 4.0) rank = 20.0;
      else if (x < 5.0) rank = 43.0;
      else if (x < 6.0) rank = 27.0;
      else if (x < 7.0) rank = 39.0;
      else rank = 23.0;
    } else if (y < 5.0) {
      if (x < 1.0) rank = 2.0;
      else if (x < 2.0) rank = 50.0;
      else if (x < 3.0) rank = 14.0;
      else if (x < 4.0) rank = 62.0;
      else if (x < 5.0) rank = 1.0;
      else if (x < 6.0) rank = 49.0;
      else if (x < 7.0) rank = 13.0;
      else rank = 61.0;
    } else if (y < 6.0) {
      if (x < 1.0) rank = 34.0;
      else if (x < 2.0) rank = 18.0;
      else if (x < 3.0) rank = 46.0;
      else if (x < 4.0) rank = 30.0;
      else if (x < 5.0) rank = 33.0;
      else if (x < 6.0) rank = 17.0;
      else if (x < 7.0) rank = 45.0;
      else rank = 29.0;
    } else if (y < 7.0) {
      if (x < 1.0) rank = 10.0;
      else if (x < 2.0) rank = 58.0;
      else if (x < 3.0) rank = 6.0;
      else if (x < 4.0) rank = 54.0;
      else if (x < 5.0) rank = 9.0;
      else if (x < 6.0) rank = 57.0;
      else if (x < 7.0) rank = 5.0;
      else rank = 53.0;
    } else {
      if (x < 1.0) rank = 42.0;
      else if (x < 2.0) rank = 26.0;
      else if (x < 3.0) rank = 38.0;
      else if (x < 4.0) rank = 22.0;
      else if (x < 5.0) rank = 41.0;
      else if (x < 6.0) rank = 25.0;
      else if (x < 7.0) rank = 37.0;
      else rank = 21.0;
    }
    return (rank + 0.5) / 64.0;
  }

  float ditherCellSize() {
    return max(floor(u_diffuseGrain + 0.5), 1.0);
  }

  vec2 ditherCellIndex(vec2 coord) {
    float size = ditherCellSize();
    return floor(floor(coord) / size);
  }

  vec2 ditherCellCenter(vec2 coord) {
    float size = ditherCellSize();
    return (ditherCellIndex(coord) + 0.5) * size;
  }

  vec3 applyPatternDither(vec3 color, vec2 coord, float paletteT) {
    const float paletteSteps = 16.0;
    vec2 seedOff = floor(vec2(u_diffuseSeed * 31.41, u_diffuseSeed * 59.26));
    vec2 cell = ditherCellIndex(coord) + seedOff;
    float threshold = clamp(patternDither8x8(cell) + (u_diffuseDitherThreshold - 0.5), 0.0, 1.0);
    float scaledT = clamp(paletteT, 0.0, 1.0) * (paletteSteps - 1.0);
    float lower = floor(scaledT);
    float upperMix = step(threshold, fract(scaledT));
    float ditherT = (lower + upperMix) / (paletteSteps - 1.0);
    vec3 paletteColor = texture2D(u_gradientRamp, vec2(clamp(ditherT, 0.0, 1.0), 0.5)).rgb;
    float adaptiveFactor = u_diffuseAdaptiveEnabled
      ? diffuseCurveValue(diffuseAdaptiveInput(color), false)
      : 1.0;
    float amount = clamp(u_diffuseScatter / 100.0, 0.0, 1.0) * adaptiveFactor;
    return mix(color, paletteColor, amount);
  }

  float applyRampRepeatT(float t) {
    float tc = clamp(t, 0.0, 1.0);
    float repeats = clamp(floor(u_rampRepeat + 0.5), 1.0, 20.0);
    if (repeats <= 1.0) return tc;
    if (tc >= 1.0) return 1.0;
    return fract(tc * repeats);
  }

  // 複数スリットの幅オフセットを考慮したスリットインデックスを計算。
  // u_slitDelta** の各 vec4 は (.xy, .zw) の2エントリを保持。slitIdx=-1 は空エントリ。
  // uniform 配列ではなくローカル配列へ写してから引く。32エントリの静的展開は
  // ANGLE/Direct3D での Generator コンパイル時間の大きな割合を占めていた。
  // 戻り値は (スリット index, 左端, 右端)。左端・右端はスリット座標上の帯の境界。
  vec3 computeSlitBand(float warpedCoord, float sw) {
    vec4 deltas[16];
    deltas[0] = u_slitDelta01;
    deltas[1] = u_slitDelta23;
    deltas[2] = u_slitDelta45;
    deltas[3] = u_slitDelta67;
    deltas[4] = u_slitDelta89;
    deltas[5] = u_slitDeltaAB;
    deltas[6] = u_slitDeltaCD;
    deltas[7] = u_slitDeltaEF;
    deltas[8] = u_slitDeltaGH;
    deltas[9] = u_slitDeltaIJ;
    deltas[10] = u_slitDeltaKL;
    deltas[11] = u_slitDeltaMN;
    deltas[12] = u_slitDeltaOP;
    deltas[13] = u_slitDeltaQR;
    deltas[14] = u_slitDeltaST;
    deltas[15] = u_slitDeltaUV;
    float cumDelta = 0.0;
    for (int index = 0; index < 32; index++) {
      vec4 pair = deltas[index / 2];
      vec2 entry = index - (index / 2) * 2 == 0 ? pair.xy : pair.zw;
      if (entry.x <= -9000.0) continue;
      float lb = entry.x * sw + cumDelta;
      float rb = lb + sw + entry.y;
      if (warpedCoord < lb) break;
      if (warpedCoord < rb) return vec3(entry.x, lb, rb);
      cumDelta += entry.y;
    }
    float idx = floor((warpedCoord - cumDelta) / sw);
    float left = idx * sw + cumDelta;
    return vec3(idx, left, left + sw);
  }

  vec2 generatorGrainDisplacement(vec2 globalCoord, float cellSize, vec2 seedOff) {
    if (u_diffuseMode != 5 && u_diffuseGrainPattern > 0) {
      return diffuseTextureDisplacement(globalCoord, cellSize, seedOff, u_diffuseMode == 1);
    }
    if (u_diffuseMode == 1) {
      vec2 ci = floor(globalCoord / max(cellSize, 0.01));
      vec2 cf = fract(globalCoord / max(cellSize, 0.01));
      vec2 cf_s = cf * cf * (3.0 - 2.0 * cf);
      vec2 h00 = diffuseHash(ci + seedOff);
      vec2 h10 = diffuseHash(ci + vec2(1.0, 0.0) + seedOff);
      vec2 h01 = diffuseHash(ci + vec2(0.0, 1.0) + seedOff);
      vec2 h11 = diffuseHash(ci + vec2(1.0, 1.0) + seedOff);
      return mix(mix(h00, h10, cf_s.x), mix(h01, h11, cf_s.x), cf_s.y);
    }
    return diffuseHash(floor(globalCoord / max(cellSize, 0.01)) + seedOff);
  }

  void main() {
    // タイル描画時はオフセットを足して、u_resolution（最終出力）空間の座標として扱う
    vec2 globalCoord = gl_FragCoord.xy + u_tileOffset;
    bool usePatternDither = u_diffuseEnabled && u_diffuseMode == 2;
    bool useCellPattern = u_diffuseEnabled && (u_diffuseMode == 3 || u_diffuseMode == 4);
    vec2 ditherCoord = ditherCellCenter(globalCoord);
    // Ordered Dither snaps to its fixed cell center. ASCII snaps to the base
    // cell center so a cell never mixes glyphs; the glyph mask itself comes from
    // the fragment position, so the glyph stays visible. Halftone keeps the
    // fragment color.
    bool useAsciiSnap = u_diffuseEnabled && u_diffuseMode == 4;
    vec2 sampleCoord = usePatternDither
      ? ditherCoord
      : (useAsciiSnap ? diffuseBaseCellCenter(globalCoord) : globalCoord);
    // imageUVは画像そのものを固定する。以降に変形されるuvはアンカー配色だけに使う。
    vec2 imageUV = globalCoord / u_resolution;
    vec2 uv = sampleCoord / u_resolution;
    vec2 manualDistortUV = uv;
    vec4 manualDistortSample = vec4(0.5, 0.5, 0.0, 1.0);
    float manualSmoothMask = 0.0;
    vec2 sourceStretchDir = vec2(1.0, 0.0);
    float sourceStretchAmount = 0.0;
    bool rawSourceActive = u_sourceImageEnabled && !u_imageGradientEnabled;

    // The bootstrap program doubles as the Noise-free V2 Generator, where
    // Manual Distort never runs. Its nine-tap smoothing is a large share of
    // the driver compile, so frames that need it use a full Generator variant.
#if !defined(KGG_BOOTSTRAP)
    if (u_manualDistortEnabled && !rawSourceActive) {
      manualDistortSample = texture2D(u_manualDistortMap, vec2(manualDistortUV.x, 1.0 - manualDistortUV.y));
      manualSmoothMask = manualDistortSample.b;
      vec2 distortOffset = (manualDistortSample.rg * 2.0 - 1.0) * u_manualDistortMaxDisplacement;
      uv += distortOffset;
    }
#endif

    // ── Slit scan (新動作: Noise 前) ──────────────────────────────────────────
    // u_slitNoiseAfter=false のとき: スリット UV シフトを先に行い、
    // 各スリット内に一貫したノイズ質感が乗るようにする。
    if (u_slitEnabled && !u_slitNoiseAfter) {
      float sw = max(u_slitWidth, 1.0);
      if (u_slitMode == 3) {
        uv = applyWaveSlitUV(uv, globalCoord, sw);
        sourceStretchDir = vec2(cos(u_slitAngle), sin(u_slitAngle));
        sourceStretchAmount = abs(u_slitWaveHeight) / max(min(u_resolution.x, u_resolution.y), 1.0);
      } else if (u_slitMode == 1 || u_slitMode == 2) {
        vec2 fragC = globalCoord - u_resolution * 0.5;
        float r_px = u_slitMode == 2 ? regularPolygonCoord(fragC) : length(fragC);
        float circCoord = r_px + u_slitParams.x;
        float slitIdx = computeSlitBand(circCoord, sw).x;
        float h = slitHash(slitIdx + u_slitParams.y * 91.7);
        float sf = u_slitAnimEnabled ? (u_slitAnimMode == 1 ? sin((h + u_slitAnimTime) * 6.28318530718) : fract(h + u_slitAnimTime) * 2.0 - 1.0) : (h * 2.0 - 1.0);
        float delta = sf * u_slitOffset * 3.14159265 + slitIdx * u_slitAngle;
        float cosD = cos(delta); float sinD = sin(delta);
        vec2 uvC = uv - 0.5;
        uv = snapSlitUVToCanvasPixel(0.5 + vec2(uvC.x * cosD - uvC.y * sinD, uvC.x * sinD + uvC.y * cosD));
        sourceStretchDir = vec2(-uvC.y, uvC.x);
        sourceStretchAmount = abs(sf * u_slitOffset);
      } else {
        float cosA = cos(u_slitAngle); float sinA = sin(u_slitAngle);
        float centerProj = dot(u_resolution * 0.5, vec2(cosA, sinA));
        float slitCoord = dot(globalCoord, vec2(cosA, sinA)) - centerProj + u_slitParams.x;
        float warpedCoord = slitCoord + sin(slitCoord / (sw * 4.0) * 6.2832 + u_slitParams.y * 37.4) * u_slitVariance * sw;
        vec3 slitBand = computeSlitBand(warpedCoord, sw);
        float slitIdx = slitBand.x;
        float h = slitHash(slitIdx + u_slitParams.y * 91.7);
        float sf = u_slitAnimEnabled ? (u_slitAnimMode == 1 ? sin((h + u_slitAnimTime) * 6.28318530718) : fract(h + u_slitAnimTime) * 2.0 - 1.0) : (h * 2.0 - 1.0);
        if (u_slitEdge.x > 0.0 && u_slitEdge.y > 0.5) {
          sf = slitBarShift(slitCoord, slitBand, dot(globalCoord - u_resolution * 0.5, vec2(-sinA, cosA)), abs(sinA) * u_resolution.x + abs(cosA) * u_resolution.y, sw);
        }
        float offA = u_slitAngle + u_slitOffsetAngle + 1.5707963;
        sourceStretchDir = vec2(cos(offA), sin(offA));
        sourceStretchAmount = abs(sf * u_slitOffset);
        uv += snapSlitOffsetToCanvasPixel(sf * u_slitOffset * sourceStretchDir);
      }
    }
    highp float diffuseGain = 1.0;
#if defined(KGG_BOOTSTRAP)
    if (!rawSourceActive) uv = applyNoiseUV(uv);
#else
    if (!rawSourceActive) {
      bool measureStretch = u_noiseEnabled && u_diffuseEnabled && u_diffuseMode <= 1 && u_diffuseLinkContrast != 0.0;
      highp vec2 stretchStep = diffuseLinkStep(u_resolution) / u_resolution;
      highp vec2 noiseInput = uv;
      highp vec2 stretchX = vec2(0.0);
      // One call site: every copy of the Noise dispatcher adds to the compile time.
      for (int i = 0; i < 3; i++) {
        if (i > 0 && !measureStretch) break;
        highp vec2 noiseUv = applyNoiseUV(noiseInput + stretchStep * vec2(i == 1 ? 1.0 : 0.0, i == 2 ? 1.0 : 0.0));
        if (i == 0) uv = noiseUv;
        else if (i == 1) stretchX = noiseUv - uv;
        else diffuseGain = diffuseLinkGain(stretchX, noiseUv - uv, u_resolution, u_noiseAmount * u_noiseScale);
      }
    }
#endif
#if KGG_PATTERN > 0
    if (patternMovesPicture()) uv.y = patternT(uv);
#endif
    highp float pickScatter = 0.0;
    highp float pickCellSize = 1.0;
    highp vec2 pickSeed = vec2(0.0);
    highp float rampShake = 0.0;
    if (u_diffuseEnabled && (u_diffuseMode <= 1 || u_diffuseMode == 5)) {
      vec2 seedOff = vec2(u_diffuseSeed * 31.41, u_diffuseSeed * 59.26);
      bool isLegacyStipple = u_diffuseMode == 5;
      float cellSize = isLegacyStipple
        ? max(u_diffuseGrain, 0.01)
        : diffuseCellSizeAtCoord(globalCoord, vec3(0.0));
      vec2 disp = generatorGrainDisplacement(globalCoord, cellSize, seedOff);
      // Mesh color is sampled once in the final color path below. Keep the
      // adaptive displacement finite without evaluating the four-corner field twice.
      vec3 adaptiveColor = u_imageGradientEnabled
        ? texture2D(u_gradientRamp, vec2(clamp(imageGradientT(imageUV), 0.0, 1.0), 0.5)).rgb
        : sampleGradientColor(uv).rgb;
      float adaptiveFactor = !isLegacyStipple && u_diffuseAdaptiveEnabled
        ? diffuseCurveValue(diffuseAdaptiveInput(adaptiveColor), false)
        : 1.0;
      if (!isLegacyStipple && u_diffuseColorPick > 0) {
        // Color Pick finishes below, where the gradient is evaluated.
        pickScatter = clamp(u_diffuseScatter, 0.0, 300.0) * adaptiveFactor * diffuseGain;
        pickCellSize = cellSize;
        pickSeed = seedOff;
        if (u_diffuseColorPick == 3) {
          rampShake = diffuseShake(disp, globalCoord, cellSize, seedOff).x * pickScatter / min(u_resolution.x, u_resolution.y);
        }
      } else {
        uv += disp * clamp(u_diffuseScatter, 0.0, 300.0) * adaptiveFactor * diffuseGain / u_resolution;
      }
    }
    // ── Slit scan (旧動作: Noise 後) ──────────────────────────────────────────
    // u_slitNoiseAfter=true のとき: 従来どおりノイズ・Diffuse 適用後にスリットを行う。
    if (u_slitEnabled && u_slitNoiseAfter) {
      float sw = max(u_slitWidth, 1.0);
      if (u_slitMode == 3) {
        uv = applyWaveSlitUV(uv, globalCoord, sw);
        sourceStretchDir = vec2(cos(u_slitAngle), sin(u_slitAngle));
        sourceStretchAmount = abs(u_slitWaveHeight) / max(min(u_resolution.x, u_resolution.y), 1.0);
      } else if (u_slitMode == 1 || u_slitMode == 2) {
        vec2 fragC = globalCoord - u_resolution * 0.5;
        float r_px = u_slitMode == 2 ? regularPolygonCoord(fragC) : length(fragC);
        float circCoord = r_px + u_slitParams.x;
        float slitIdx = computeSlitBand(circCoord, sw).x;
        float h = slitHash(slitIdx + u_slitParams.y * 91.7);
        float sf = u_slitAnimEnabled ? (u_slitAnimMode == 1 ? sin((h + u_slitAnimTime) * 6.28318530718) : fract(h + u_slitAnimTime) * 2.0 - 1.0) : (h * 2.0 - 1.0);
        float delta = sf * u_slitOffset * 3.14159265 + slitIdx * u_slitAngle;
        float cosD = cos(delta); float sinD = sin(delta);
        vec2 uvC = uv - 0.5;
        uv = snapSlitUVToCanvasPixel(0.5 + vec2(uvC.x * cosD - uvC.y * sinD, uvC.x * sinD + uvC.y * cosD));
        sourceStretchDir = vec2(-uvC.y, uvC.x);
        sourceStretchAmount = abs(sf * u_slitOffset);
      } else {
        float cosA = cos(u_slitAngle); float sinA = sin(u_slitAngle);
        float centerProj = dot(u_resolution * 0.5, vec2(cosA, sinA));
        float slitCoord = dot(globalCoord, vec2(cosA, sinA)) - centerProj + u_slitParams.x;
        float warpedCoord = slitCoord + sin(slitCoord / (sw * 4.0) * 6.2832 + u_slitParams.y * 37.4) * u_slitVariance * sw;
        vec3 slitBand = computeSlitBand(warpedCoord, sw);
        float slitIdx = slitBand.x;
        float h = slitHash(slitIdx + u_slitParams.y * 91.7);
        float sf = u_slitAnimEnabled ? (u_slitAnimMode == 1 ? sin((h + u_slitAnimTime) * 6.28318530718) : fract(h + u_slitAnimTime) * 2.0 - 1.0) : (h * 2.0 - 1.0);
        if (u_slitEdge.x > 0.0 && u_slitEdge.y > 0.5) {
          sf = slitBarShift(slitCoord, slitBand, dot(globalCoord - u_resolution * 0.5, vec2(-sinA, cosA)), abs(sinA) * u_resolution.x + abs(cosA) * u_resolution.y, sw);
        }
        float offA = u_slitAngle + u_slitOffsetAngle + 1.5707963;
        sourceStretchDir = vec2(cos(offA), sin(offA));
        sourceStretchAmount = abs(sf * u_slitOffset);
        uv += snapSlitOffsetToCanvasPixel(sf * u_slitOffset * sourceStretchDir);
      }
    }

    if (rawSourceActive) {
      vec4 sourceColor = sampleSourceImageRaw(uv);
      sourceColor.rgb *= patternShade;
#if KGG_PATTERN == 10
      vec2 besideUv = printShift();
      sourceColor.rgb = patternFinish(sourceColor.rgb, vec2(
        printDarkness(sampleSourceImageRaw(uv + besideUv).rgb),
        printDarkness(sampleSourceImageRaw(uv - besideUv).rgb)
      ), uv);
#elif KGG_PATTERN == 11
      sourceColor.rgb = patternFinish(sourceColor.rgb, vec2(0.0), uv);
#endif
      if (usePatternDither) {
        float sourcePaletteT = dot(clamp(sourceColor.rgb, 0.0, 1.0), vec3(0.299, 0.587, 0.114));
        sourceColor.rgb = applyPatternDither(sourceColor.rgb, globalCoord, sourcePaletteT);
      } else if (useCellPattern) {
        float cellSize = diffuseCellSizeAtCoord(globalCoord, sourceColor.rgb);
        sourceColor.rgb = u_diffuseMode == 3
          ? applyDiffuseHalftone(sourceColor.rgb, globalCoord, cellSize)
          : applyDiffuseAscii(sourceColor.rgb, globalCoord, cellSize);
        sourceColor.a = 1.0;
      }
      gl_FragColor = applyImageMask(sourceColor, globalCoord);
      return;
    }

    bool meshGradient = (u_gradientType == 6 || u_gradientType == 7);
    float sourceAlpha = u_imageGradientEnabled ? sampleImageGradient(imageUV).a : 1.0;
#if KGG_PATTERN > 0
    // One call: a second copy of the pattern adds a third to the compile time.
    float t = computeGradientT(uv);
    if (u_imageGradientEnabled) t = mix(imageGradientT(imageUV), t, u_imageGradientAnchorInfluence);
#else
    float t = u_imageGradientEnabled
      ? mix(imageGradientT(imageUV), computeGradientT(uv), u_imageGradientAnchorInfluence)
      : computeGradientT(uv);
#endif
    // The smoothing taps below evaluate other points, so keep this one's light.
    float shade = u_imageGradientEnabled ? mix(1.0, patternShade, clamp(u_imageGradientAnchorInfluence, 0.0, 1.0)) : patternShade;
#if !defined(KGG_BOOTSTRAP)
    if (u_manualDistortEnabled && !u_imageGradientEnabled && !meshGradient) {
      float smoothPasses = manualSmoothMask * 8.0;
      if (smoothPasses > 0.001) {
        vec2 px = (u_manualDistortSmoothRadius * (1.0 + smoothPasses * 0.08)) / u_resolution;
        float avgT = 0.0;
#if KGG_PATTERN > 0
        // One place that samples the pattern, which the compiler then inlines once.
        for (int i = 0; i < 9; i++) {
          float n = float(i);
          avgT += computeGradientT(uv + px * vec2(mod(n, 3.0) - 1.0, floor(n / 3.0) - 1.0));
        }
#else
        avgT += computeGradientT(uv + vec2(-px.x, -px.y));
        avgT += computeGradientT(uv + vec2( 0.0,  -px.y));
        avgT += computeGradientT(uv + vec2( px.x, -px.y));
        avgT += computeGradientT(uv + vec2(-px.x,  0.0));
        avgT += t;
        avgT += computeGradientT(uv + vec2( px.x,  0.0));
        avgT += computeGradientT(uv + vec2(-px.x,  px.y));
        avgT += computeGradientT(uv + vec2( 0.0,   px.y));
        avgT += computeGradientT(uv + vec2( px.x,  px.y));
#endif
        avgT /= 9.0;
        float mixAmt = clamp(1.0 - pow(max(1.0 - u_manualDistortSmoothStrength, 0.001), smoothPasses), 0.0, 1.0);
        t = mix(t, avgT, mixAmt);
      }
    }
#endif
    if (rampShake != 0.0) t = clamp(t + rampShake, 0.0, 1.0);
    float rampT = applyRampRepeatT(t);
    vec4 rampColor;
    if (meshGradient) {
      vec4 meshColor = sampleMeshGradient(uv);
#if !defined(KGG_BOOTSTRAP)
      if (u_manualDistortEnabled && !u_imageGradientEnabled) {
        float smoothPasses = manualSmoothMask * 8.0;
        if (smoothPasses > 0.001) {
          vec2 px = (u_manualDistortSmoothRadius * (1.0 + smoothPasses * 0.08)) / u_resolution;
          vec4 averageColor = vec4(0.0);
          averageColor += sampleMeshGradient(uv + vec2(-px.x, -px.y));
          averageColor += sampleMeshGradient(uv + vec2( 0.0,  -px.y));
          averageColor += sampleMeshGradient(uv + vec2( px.x, -px.y));
          averageColor += sampleMeshGradient(uv + vec2(-px.x,  0.0));
          averageColor += meshColor;
          averageColor += sampleMeshGradient(uv + vec2( px.x,  0.0));
          averageColor += sampleMeshGradient(uv + vec2(-px.x,  px.y));
          averageColor += sampleMeshGradient(uv + vec2( 0.0,   px.y));
          averageColor += sampleMeshGradient(uv + vec2( px.x,  px.y));
          averageColor /= 9.0;
          float mixAmount = clamp(1.0 - pow(max(1.0 - u_manualDistortSmoothStrength, 0.001), smoothPasses), 0.0, 1.0);
          if (u_gradientType == 6) meshColor = mix(meshColor, averageColor, mixAmount);
        }
      }
#endif
      if (u_imageGradientEnabled) {
        vec4 imageGradientColor = texture2D(u_gradientRamp, vec2(applyRampRepeatT(imageGradientT(imageUV)), 0.5));
        rampColor = mix(imageGradientColor, meshColor, clamp(u_imageGradientAnchorInfluence, 0.0, 1.0));
      } else {
        rampColor = meshColor;
      }
    } else {
      rampColor = texture2D(u_gradientRamp, vec2(rampT, 0.5));
#if defined(KGG_COLOR_PICK)
      // Similar, Average, and Misregister. Only this variant holds the loop: it adds seconds to the compile.
      if (pickScatter > 0.0 && u_diffuseColorPick != 3) {
        highp vec4 picked = vec4(0.0);
        highp float nearest = 1.0e9;
        for (int i = 0; i < DIFFUSE_PICKS; i++) {
          highp vec2 grain = generatorGrainDisplacement(globalCoord, pickCellSize, pickSeed + diffusePickSeed(i));
          float pickT = applyRampRepeatT(computeGradientT(uv + (grain * diffusePickReach(i) + diffusePickShift(i)) * pickScatter / u_resolution));
          diffusePickAdd(i, texture2D(u_gradientRamp, vec2(pickT, 0.5)), rampColor, picked, nearest);
        }
        rampColor = diffusePickResult(picked);
      }
#endif
    }
    vec3 color = rampColor.rgb;
    float rampAlpha = rampColor.a;
    if (usePatternDither) {
      float paletteT = meshGradient
        ? dot(clamp(color, 0.0, 1.0), vec3(0.299, 0.587, 0.114))
        : rampT;
      color = applyPatternDither(color, globalCoord, paletteT) * shade;
    } else {
      color *= shade;
    }
#if KGG_PATTERN == 10 || KGG_PATTERN == 11
    // Over the Ramp colors that Dither picks, under the cells of Halftone and ASCII.
    color = patternFinish(color, patternBeside(uv), uv);
#endif
    if (useCellPattern) {
      float cellSize = diffuseCellSizeAtCoord(globalCoord, color);
      color = u_diffuseMode == 3
        ? applyDiffuseHalftone(color, globalCoord, cellSize)
        : applyDiffuseAscii(color, globalCoord, cellSize);
    }

    gl_FragColor = vec4(color, useCellPattern ? 1.0 : rampAlpha * sourceAlpha);
    gl_FragColor = applyImageMask(gl_FragColor, globalCoord);
  }
