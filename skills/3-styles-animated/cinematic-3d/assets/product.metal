#include <metal_stdlib>
using namespace metal;
typedef float3 V;
typedef float2 P;
constant float pi = 3.14159265;
P rotate2(P v, float a) { return P(cos(a) * v.x - sin(a) * v.y, sin(a) * v.x + cos(a) * v.y); }
float box(V p, V b, float bevel) {
  V d = abs(p) - b + bevel;
  return length(max(d, 0.)) + min(0., max(d.x, max(d.y, d.z))) - bevel;
}
float cylinder(P q, float r, float h) {
  P d = q - P(r, h);
  return min(0., max(d.x, d.y)) + length(max(d, 0.));
}
void part(thread P &res, float d, float id) {
  if (d < res.x)
    res = P(d, id);
}
P scene(V p, bool block) {
  float bevel = block ? .004 : .125;
  P res = P(box(p, V(1.34, .81, .41), bevel), 1.);
  P lens = p.xy - P(.12, -.056);
  float rad = length(lens);
  if (block) {
    part(res, cylinder(P(rad, abs(p.z - .622)), .61, .327), 3.);
    part(res, box(p - V(-.91, .854, 0), V(.18, .057, .12), .001), 2.);
    return res;
  }
  part(res, box(p - V(0, .622, 0), V(1.352, .204, .419), .084), 2.);
  part(res, box(p - V(0, -.726, 0), V(1.346, .089, .415), .066), 2.);
  part(res, box(p - V(0, .754, 0), V(.416, .246, .34), .091), 2.);
  part(res, box(p - V(0, .815, .327), V(.269, .112, .046), .034), 4.);
  part(res, box(p - V(-.945, .61, .41), V(.254, .102, .021), .024), 6.);
  part(res, box(p - V(.964, .595, .412), V(.147, .083, .025), .02), 4.);
  part(res, cylinder(P(length(p.xz - P(-.92, 0)), abs(p.y - .868)), .221, .067), 3.);
  part(res, cylinder(P(length(p.xz - P(-.92, 0)), abs(p.y - .946)), .137, .034), 5.);
  part(res, cylinder(P(length(p.xz - P(.913, 0)), abs(p.y - .872)), .259, .095), 3.);
  part(res, cylinder(P(rad, abs(p.z - .446)), .678, .084), 2.);
  part(res, cylinder(P(rad, abs(p.z - .617)), .62, .12), 3.);
  part(res, cylinder(P(rad, abs(p.z - .751)), .627, .018), 5.);
  part(res, cylinder(P(rad, abs(p.z - .807)), .61, .041), 2.);
  part(res, cylinder(P(rad, abs(p.z - .865)), .595, .082), 3.);
  part(res, max(abs(rad - .549) - .037, abs(p.z - .963) - .027), 2.);
  part(res, max(abs(rad - .48) - .032, abs(p.z - .952) - .018), 3.);
  part(res, (length(V(lens, (p.z - .878) * 3.79)) - .417) * .265, 4.);
  return res;
}
V normal(V p, bool block) {
  V e = V(.001, 0, 0);
  return normalize(V(scene(p + e, block).x - scene(p - e, block).x,
                     scene(p + e.yxz, block).x - scene(p - e.yxz, block).x,
                     scene(p + e.zyx, block).x - scene(p - e.zyx, block).x));
}
V softboxes(V v) {
  float left = pow(saturate(dot(v, normalize(V(-1., 1., .34)))), 8.);
  float strip = exp(-abs(v.x - .644) * 26.) * smoothstep(-.5, .4, v.y);
  return V(.14, .125, .11) + V(1.32, 1.15, .88) * left + V(.74, .94, 1.4) * strip +
         V(.51, .635, .83) * smoothstep(.07, .82, v.y);
}
V shade(V p, V v, float id, bool block) {
  V n = normal(p, block);
  V key = normalize(V(-.7, .98, .89));
  float diffuse = saturate(dot(key, n));
  if (block)
    return V(id == 1 ? .74 : .43) * (.74 + .26 * diffuse);
  float ao = 1., shadow = 1.;
  for (int i = 1; i <= 5; i++) {
    float d = .012 * i * i;
    ao -= .131 * saturate(1. - scene(p + d * n, false).x / d);
    shadow = min(shadow, saturate(8. * scene(p + d * key + .004 * n, false).x / d));
  }
  P q = p.xy - P(.12, -.056);
  V base = V(.029, .031, .034);
  float shine = .104;
  if (id == 1) {
    float pebble = sin(p.x * 219. + p.z * 173.) * sin(p.y * 220.);
    base = V(.049, .098, .109) * (.91 + .14 * pebble);
    n = normalize(n + V(.047 * pebble));
  } else if (id == 2) {
    base = V(.36, .357, .33);
    shine = .71;
  } else if (id == 3) {
    float ribs = sin(atan2(q.y, q.x) * 128.);
    if (p.y > .824)
      ribs = sin(atan2(p.z, p.x - sign(p.x) * .914) * 76.);
    if (abs(n.z) < .55 || p.y > .824)
      base += .041 * (1. + ribs);
    if (p.z > .944 && length(q) > .45)
      base += .069 * step(.91, sin(atan2(q.y, q.x) * 60.));
    shine = .135;
  } else if (id == 4) {
    V refl = reflect(v, n);
    float iris = smoothstep(.15, .16, length(q)) * (1. - smoothstep(.26, .27, length(q)));
    return V(.006, .011, .029) + V(.023, .055, .062) * iris + softboxes(refl) * V(.14, .35, .386) +
           V(.22, .072, .37) * pow(saturate(dot(refl, normalize(V(.5, -.35, .8)))), 13.);
  } else if (id == 5) {
    base = V(.924, .123, .039);
    shine = .26;
  } else
    base = V(.95, .83, .622) * (.8 + .15 * sin(p.x * 196.));
  float fresnel = pow(1. - saturate(dot(n, -v)), 4.);
  return ao * (base * (.48 + diffuse * shadow * .89) +
               softboxes(reflect(v, n)) * (shine + .24 * fresnel));
}
V sampleScene(P xy, float t, float mode) {
  float ang = .78 * sin(1.13 * t - .84);
  V o = V(0, 1.03 + .525 * sin(1.28 * t), 5.18);
  o.xz = rotate2(o.xz, ang);
  V fw = normalize(V(0, .06, .182) - o);
  V rt = normalize(cross(fw, V(0, 1, 0)));
  V rd = normalize(fw * 1.41 + rt * xy.x + cross(rt, fw) * xy.y);
  float reveal = (t - 1.11) * 2.1 - .58;
  bool block = mode == 1. || (mode == 0. && xy.x > reveal);
  float ground = rd.y < 0. ? (-.817 - o.y) / rd.y : 1e4;
  V p = o + rd * ground;
  V col = V(.396, .589, .59);
  if (!block) {
    col = mix(V(.899, .745, .594), V(.246, .125, .093), smoothstep(.0, 12., length(p.xz)));
    float shadow =
        exp(-dot((p.xz - P(.49, -.48)) * P(.63, 1.23), (p.xz - P(.49, -.48)) * P(.63, 1.23)));
    col *= 1. - .56 * shadow - .38 * exp(-7. * length(max(abs(p.xz) - P(1.16, .33), 0.)));
  }
  float d = 1.96;
  for (int i = 0; i < 114 && d < min(ground, 8.); i++) {
    V hit = o + rd * d;
    P val = scene(hit, block);
    if (val.x < .00085) {
      col = shade(hit, rd, val.y, block);
      break;
    }
    d += val.x * .92;
  }
  if (mode == 0.)
    col += V(.89, .82, .63) * exp(-abs(xy.x - reveal) * 117.);
  return saturate(col);
}
kernel void render(constant float4 &info [[buffer(0)]], device uchar4 *out [[buffer(1)]],
                   uint2 id [[thread_position_in_grid]]) {
  P point = (P(id) + .5 - info.xy * .5) * P(1., -1.) / min(info.x, info.y);
  float dx = .245 / min(info.x, info.y);
  V color = V(0.);
  for (int j = 0; j < 4; j++)
    color += sampleScene(point + P(j & 1 ? dx : -dx, j & 2 ? dx : -dx), info.z, info.w);
  out[id.y * uint(info.x) + id.x] = uchar4(float4(color * .25, 1.) * 255.);
}
