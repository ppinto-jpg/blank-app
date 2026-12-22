// Igual que buque_ag04 pero con boquetes: recorta la chapa dentro de cada caja y quema el borde.
// Se usa recién cuando se abre el primer boquete (el descarte cuesta en celulares).
shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_disabled;
uniform int n_huecos = 0;
uniform vec4 hc[40];
uniform vec4 hs[40];
varying vec3 mundo;
void vertex() { mundo = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
float ruido(vec3 p) { return sin(p.x * 11.0 + p.y * 7.0) * 0.5 + sin(p.z * 13.0 - p.y * 17.0 + p.x * 5.0) * 0.35 + sin(p.y * 31.0 + p.z * 23.0) * 0.15; }
void fragment() {
	float borde = 1.0;
	for (int i = 0; i < n_huecos; i++) {
		vec3 d = abs(mundo - hc[i].xyz) - hs[i].xyz;
		float e = max(d.x, max(d.y, d.z));
		if (e < 0.35) {
			float r = ruido(mundo * 1.3) * 0.06;
			if (e < r - 0.02) discard;
			borde = min(borde, clamp((e - r + 0.02) / 0.22, 0.0, 1.0));
		}
	}
	float ao = mix(0.6, 1.0, clamp(UV.x * 1.4, 0.0, 1.0));
	float luz = min(UV.y, 1.0);
	float emi = max(UV.y - 1.0, 0.0);
	vec3 col = mix(vec3(0.05, 0.04, 0.035), COLOR.rgb, borde);
	if (!FRONT_FACING) { col = vec3(0.09, 0.07, 0.06); NORMAL = -NORMAL; }
	ALBEDO = col;
	AO = ao;
	ROUGHNESS = 0.9;
	EMISSION = col * vec3(1.0, 0.95, 0.86) * luz * (0.55 + 0.25 * ao) + vec3(1.0, 0.96, 0.85) * emi * borde;
}
