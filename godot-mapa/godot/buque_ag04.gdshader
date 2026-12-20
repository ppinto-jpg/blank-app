// Material del buque AG-V04: color por vértice (pintura), UV.x = oclusión en los pies de los mamparos,
// UV.y = luz propia de los interiores (lámparas). UV.y > 1 = luminaria encendida.
shader_type spatial;
render_mode cull_back, diffuse_lambert, specular_disabled;
void fragment() {
	float ao = mix(0.6, 1.0, clamp(UV.x * 1.4, 0.0, 1.0));
	float luz = min(UV.y, 1.0);
	float emi = max(UV.y - 1.0, 0.0);
	ALBEDO = COLOR.rgb;
	AO = ao;
	ROUGHNESS = 0.9;
	// los interiores no dependen del sol: luz cálida propia, más fuerte en pisos que en techos
	EMISSION = COLOR.rgb * vec3(1.0, 0.95, 0.86) * luz * (0.55 + 0.25 * ao) + vec3(1.0, 0.96, 0.85) * emi;
}
