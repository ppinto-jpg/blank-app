// Mar: olas suaves con espuma en las crestas y reflejo del cielo.
shader_type spatial;
render_mode unshaded, cull_disabled;
uniform vec3 profundo : source_color = vec3(0.03, 0.18, 0.32);
uniform vec3 claro : source_color = vec3(0.12, 0.42, 0.6);
uniform vec3 cielo : source_color = vec3(0.71, 0.83, 0.92);
uniform float niebla_densidad = 0.0018;
varying vec3 wpos;
varying float h;
float ola(vec2 p, vec2 d, float f, float a, float s) { return a * sin(dot(p, d) * f + TIME * s); }
void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	h = ola(w.xz, normalize(vec2(1.0, 0.3)), 0.08, 0.35, 0.9) + ola(w.xz, normalize(vec2(-0.4, 1.0)), 0.13, 0.18, 1.3) + ola(w.xz, vec2(0.7, 0.7), 0.31, 0.06, 2.1);
	VERTEX.y += h;
	wpos = w;
}
void fragment() {
	vec3 dx = dFdx(wpos), dy = dFdy(wpos);
	vec3 n = normalize(cross(dy, dx));
	vec3 v = normalize(CAMERA_POSITION_WORLD - wpos);
	float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
	vec3 c = mix(profundo, claro, clamp(h * 0.9 + 0.4, 0.0, 1.0));
	c = mix(c, cielo, fres * 0.7);
	c += vec3(smoothstep(0.38, 0.52, h)) * 0.25;
	float d = length(CAMERA_POSITION_WORLD - wpos);
	ALBEDO = mix(c, cielo, 1.0 - exp(-niebla_densidad * d));
}
