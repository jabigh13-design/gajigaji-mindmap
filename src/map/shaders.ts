// 마인드맵 Three.js 셰이더. 노드 모양은 사각형 하나 위에 거리 함수(SDF)로 그린다: 원·알약·둥근 사각형과
// 학생이 고르는 모양(구름·말풍선·쪽지·육각·번쩍·리본, shapes.ts 와 같은 번호), 그림자, 은은한 빛,
// 선택 테두리, 글자 텍스처를 한 번에 합친다.

const sdBox = /* glsl */ `
float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec4 over(vec4 top, vec4 bot) {
  float a = top.a + bot.a * (1.0 - top.a);
  vec3 c = (top.rgb * top.a + bot.rgb * bot.a * (1.0 - top.a)) / max(a, 1e-4);
  return vec4(c, a);
}`;

export const nodeVert = /* glsl */ `
uniform vec2 uSize;
uniform float uPad;
uniform mat2 uDeform;
varying vec2 vLocal;
void main() {
  vec2 p = position.xy * (uSize + 2.0 * uPad);
  vLocal = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(uDeform * p, 0.0, 1.0);
}`;

// 잎 노드 모양. 0 알약 1 구름 2 말풍선 3 쪽지 4 육각 5 번쩍 6 리본.
// 구름·번쩍은 둘레를 따라 잰 길이(perimU)로 혹·가시를 같은 간격으로 놓는다.
const shapeFns = /* glsl */ `
uniform float uShape;
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
  vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2;
  vec2 v0 = p - p0, v1 = p - p1, v2 = p - p2;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)),
                   vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))),
                   vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}
float perimU(vec2 p, vec2 b) {
  if (b.x - abs(p.x) < b.y - abs(p.y)) {
    float y = clamp(p.y, -b.y, b.y);
    return p.x > 0.0 ? y + b.y : 2.0 * b.y + 2.0 * b.x + (b.y - y);
  }
  float x = clamp(p.x, -b.x, b.x);
  return p.y > 0.0 ? 2.0 * b.y + (b.x - x) : 4.0 * b.y + 2.0 * b.x + (x + b.x);
}
float waveD(vec2 p, vec2 hb, float amp, float gap, float r, bool spiky) {
  vec2 b = hb - amp;
  float P = 4.0 * (b.x + b.y);
  float n = max(6.0, floor(P / gap + 0.5));
  float f = fract(perimU(p, b) / P * n);
  float w = spiky ? 1.0 - abs(2.0 * f - 1.0) : sqrt(max(0.0, 1.0 - (2.0 * f - 1.0) * (2.0 * f - 1.0)));
  return sdBox(p, b, min(r, b.y)) - amp * w;
}
float shapeD(vec2 p, vec2 hb, float r) {
  if (uShape < 0.5) return sdBox(p, hb, r);
  if (uShape < 1.5) return waveD(p, hb, min(7.0, hb.y * 0.3), 25.0, 16.0, false);
  if (uShape < 2.5) {
    float t = 9.0;
    float body = sdBox(p - vec2(0.0, t * 0.5), hb - vec2(0.0, t * 0.5), r);
    float x0 = -hb.x + max(20.0, hb.x * 0.32);
    float tail = sdTri(p, vec2(x0, -hb.y + t + 6.0), vec2(x0 + 15.0, -hb.y + t + 6.0), vec2(x0 - 5.0, -hb.y));
    return smin(body, tail, 4.0);
  }
  if (uShape < 3.5) {
    float c = min(13.0, hb.y * 0.55);
    return max(sdBox(p, hb, 4.0), (p.x + p.y - (hb.x + hb.y - c)) * 0.70710678);
  }
  if (uShape < 4.5) {
    vec2 q = abs(p);
    vec2 b = hb - 3.0;
    vec2 n = normalize(vec2(b.y, b.y * 0.55));
    return max(q.y - b.y, dot(q - vec2(b.x, 0.0), n)) - 3.0;
  }
  if (uShape < 5.5) return waveD(p, hb, 8.0, 17.0, 8.0, true);
  vec2 q = abs(p);
  float k = hb.y * 0.5;
  return max(sdBox(p, hb, 2.5), dot(q - vec2(hb.x - k, 0.0), normalize(vec2(hb.y, -k))));
}
/** 쪽지 모양의 접힌 귀퉁이(0~1). */
float foldA(vec2 p, vec2 hb, float aa) {
  if (uShape < 2.5 || uShape > 3.5) return 0.0;
  float c = min(13.0, hb.y * 0.55);
  vec2 q = p - (hb - c);
  return smoothstep(-aa, aa, min(q.x, q.y));
}`;

export const nodeFrag = /* glsl */ `
uniform vec2 uSize;
uniform float uRadius;
uniform vec3 uFill;
uniform vec3 uEdge;
uniform float uEdgeA;
uniform vec3 uGlowColor;
uniform float uGlow;
uniform float uSel;
uniform float uAlpha;
uniform float uOrbit;
uniform float uTime;
uniform sampler2D uTex;
varying vec2 vLocal;
${sdBox}
${shapeFns}
void main() {
  vec2 hb = uSize * 0.5;
  float d = shapeD(vLocal, hb, uRadius);
  float aa = max(fwidth(d), 0.6);
  vec4 col = vec4(0.0);

  float ds = shapeD(vLocal - vec2(0.0, -5.0), hb, uRadius);
  col = vec4(0.13, 0.14, 0.2, 0.12 * (1.0 - smoothstep(-6.0, 18.0, ds)));

  float outside = smoothstep(-aa, aa, d);
  float g = uGlow * exp(-max(d, 0.0) / 26.0) * outside;
  col = over(vec4(uGlowColor, clamp(g, 0.0, 1.0) * 0.6), col);

  if (uOrbit > 0.0) {
    float ring = 1.0 - smoothstep(0.8, 0.8 + aa, abs(d - 16.0));
    float ang = atan(vLocal.y, vLocal.x);
    float dash = step(0.0, sin(ang * 36.0 + uTime * 0.6));
    col = over(vec4(uFill, ring * dash * 0.22 * uOrbit), col);
  }

  float fillA = 1.0 - smoothstep(-aa, aa, d);
  float edgeBand = smoothstep(-2.4 - aa, -2.4 + aa, d);
  vec3 fill = mix(uFill, uEdge, edgeBand * uEdgeA);
  fill = mix(fill, mix(uFill, uEdge, 0.42), foldA(vLocal, hb, aa));
  col = over(vec4(fill, fillA), col);

  vec2 uv = vLocal / uSize + 0.5;
  if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
    vec4 t = texture2D(uTex, uv);
    col = over(vec4(t.rgb, t.a * fillA), col);
  }

  float sel = uSel * (smoothstep(5.0 - aa, 5.0 + aa, d) * (1.0 - smoothstep(9.0 - aa, 9.0 + aa, d)));
  col = over(vec4(0.18, 0.19, 0.21, sel), col);

  gl_FragColor = vec4(col.rgb, col.a * uAlpha);
}`;

export const rippleVert = nodeVert;
export const rippleFrag = /* glsl */ `
uniform vec2 uSize;
uniform float uRadius;
uniform float uR;
uniform float uWidth;
uniform float uFade;
uniform vec3 uColor;
varying vec2 vLocal;
${sdBox}
void main() {
  float d = sdBox(vLocal, uSize * 0.5, uRadius);
  float aa = max(fwidth(d), 0.6);
  float a = 1.0 - smoothstep(uWidth - aa, uWidth + aa, abs(d - uR));
  gl_FragColor = vec4(uColor, a * uFade);
}`;

export const gooVert = /* glsl */ `
varying vec2 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const gooFrag = /* glsl */ `
uniform vec2 uP1;
uniform vec2 uP2;
uniform vec2 uS1;
uniform vec2 uS2;
uniform float uR1;
uniform float uR2;
uniform float uK;
uniform vec3 uC1;
uniform vec3 uC2;
uniform float uAlpha;
varying vec2 vW;
${sdBox}
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
void main() {
  float d1 = sdBox(vW - uP1, uS1 * 0.5, uR1);
  float d2 = sdBox(vW - uP2, uS2 * 0.5, uR2);
  float d = smin(d1, d2, uK);
  float aa = max(fwidth(d), 0.6);
  float a = 1.0 - smoothstep(-aa, aa, d);
  vec2 ax = uP2 - uP1;
  float t = clamp(dot(vW - uP1, ax) / max(dot(ax, ax), 1.0), 0.0, 1.0);
  gl_FragColor = vec4(mix(uC1, uC2, smoothstep(0.25, 0.85, t)), a * uAlpha);
}`;

export const edgeVert = /* glsl */ `
attribute vec3 aColor;
attribute float aAlong;
attribute float aAlpha;
attribute float aActive;
varying vec3 vColor;
varying float vAlong;
varying float vAlpha;
varying float vActive;
void main() {
  vColor = aColor; vAlong = aAlong; vAlpha = aAlpha; vActive = aActive;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const edgeFrag = /* glsl */ `
uniform float uTime;
varying vec3 vColor;
varying float vAlong;
varying float vAlpha;
varying float vActive;
void main() {
  float phase = fract(uTime * 0.45 - vAlong * 0.9);
  float band = smoothstep(0.0, 0.07, phase) * (1.0 - smoothstep(0.07, 0.24, phase));
  vec3 c = mix(vColor, vec3(1.0), band * 0.6 * vActive);
  c = mix(c, c * 1.08, vActive * (0.5 + 0.5 * sin(uTime * 3.0)));
  gl_FragColor = vec4(c, vAlpha);
}`;

export const pointsVert = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
attribute float aAlpha;
uniform float uPx;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor; vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPx / max(-mv.z, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

export const pointsFrag = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p);
  float a = 1.0 - smoothstep(0.32, 0.5, d);
  if (a <= 0.0) discard;
  gl_FragColor = vec4(vColor, a * vAlpha);
}`;

export const gridVert = gooVert;
export const gridFrag = /* glsl */ `
uniform float uZoom;
varying vec2 vW;
void main() {
  float sp = 36.0;
  vec2 g = mod(vW + sp * 0.5, sp) - sp * 0.5;
  float d = length(g);
  float aa = max(fwidth(d), 0.4);
  float a = 1.0 - smoothstep(1.5 - aa, 1.5 + aa, d);
  a *= clamp((uZoom - 0.16) / 0.3, 0.0, 1.0);
  gl_FragColor = vec4(0.82, 0.84, 0.89, a * 0.85);
}`;
