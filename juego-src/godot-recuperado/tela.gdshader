// Ropa y equipo de los soldados: color plano + trama/relieve repetible (tela, cuero, pintura)
// tomada de las mismas texturas de detalle del buque.
shader_type spatial;
render_mode cull_back;
uniform vec3 color : source_color = vec3(0.3);
uniform float rugosidad = 0.85;
uniform int capa = 7;
uniform float escala = 4.0;
uniform float metal = 0.0;
uniform sampler2DArray detalle_cr : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray detalle_n : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
void fragment() {
	vec3 uvw = vec3(UV * escala, float(capa));
	vec4 cr = texture(detalle_cr, uvw);
	ALBEDO = color * (0.9 + cr.r * 0.2);
	ROUGHNESS = clamp(rugosidad + (cr.g - 0.7) * 0.2, 0.05, 1.0);
	METALLIC = metal;
	NORMAL_MAP = texture(detalle_n, uvw).rgb;
	NORMAL_MAP_DEPTH = 0.35;
	// Pliegues y rincones algo más oscuros (borde contra la vista).
	float borde = 1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0);
	ALBEDO *= 1.0 - borde * 0.25;
}
