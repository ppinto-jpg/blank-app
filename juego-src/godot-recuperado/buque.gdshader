// Buque con aspecto realista:
// · Color de la pintura por vértice (paleta de Blender); el alfa trae el tipo de superficie.
// · Texturas de detalle repetibles por tipo (chapa, piso antideslizante, contenedor corrugado,
//   casco, pintura amarilla, metal, lona, madera), proyectadas en el eje dominante de cada cara:
//   manchado de la pintura, costuras, chorreados, granulado, corrugado y relieve (mapa de normales).
// · Luz: el sol directo con sombras nítidas lo pone Godot en tiempo real; la luz de cielo
//   (oclusión) y el rebote del sol vienen horneados de Blender (Cycles) en la UV.
shader_type spatial;
render_mode cull_back, depth_draw_opaque;
uniform sampler2DArray detalle_cr : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray detalle_n : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 color_rebote : source_color = vec3(1.0, 0.92, 0.82);
uniform float fuerza_rebote = 5.0;
uniform float cielo_minimo = 0.13;
uniform float relleno_cielo = 1.9;
uniform float detalle = 1.0;
uniform int depurar = 0;   // 1 cielo, 2 color, 3 normal, 4 tipo
// Tamaño en metros de cada textura por tipo (0..8).
const float ESCALA[9] = float[](2.4, 1.6, 2.44, 3.0, 1.0, 1.0, 2.4, 0.6, 1.2);
const float METAL[9] = float[](0.15, 0.0, 0.25, 0.1, 0.1, 0.55, 0.1, 0.0, 0.0);
varying vec3 wpos;
varying vec3 wnor;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}
void fragment() {
	int id = int(clamp(floor(UV2.x + 0.5), 0.0, 8.0));
	vec3 an = abs(wnor);
	bool piso = wnor.y > 0.7 && id != 2 && id != 4 && id != 5 && id != 7 && id != 8;
	int capa = piso ? 1 : id;
	float esc = ESCALA[capa];
	// Proyección por el eje dominante (el buque es casi todo cajas alineadas).
	vec2 uv;
	if (an.y >= an.x && an.y >= an.z) uv = wpos.xz;
	else if (an.x >= an.z) uv = vec2(wpos.z, -wpos.y);
	else uv = vec2(wpos.x, -wpos.y);
	uv /= esc;
	vec4 cr = texture(detalle_cr, vec3(uv, float(capa)));
	vec3 nm = texture(detalle_n, vec3(uv, float(capa))).rgb;
	float mult = mix(1.0, cr.r * 2.0, detalle);
	// Ninguna pintura real baja de ~4 % de reflectancia; el casco venía casi negro.
	vec3 base = max(COLOR.rgb, vec3(id == 3 ? 0.06 : 0.04)) * mult;
	ALBEDO = base;
	ROUGHNESS = clamp(cr.g, 0.05, 1.0);
	METALLIC = METAL[capa];
	NORMAL_MAP = mix(vec3(0.5, 0.5, 1.0), nm, detalle);
	NORMAL_MAP_DEPTH = 1.0;
	// Luz horneada: cielo como oclusión del ambiente, rebote del sol como luz propia tenue.
	// Donde el horneado no llegó (vino en cero) se usa una oclusión típica según la orientación.
	float tipica = 0.55 + 0.25 * clamp(wnor.y, 0.0, 1.0);
	float cielo = max(UV.x, cielo_minimo);
	AO = cielo;
	AO_LIGHT_AFFECT = 0.1;
	// Relleno del cielo (el ambiente de Compatibility es pobre) + rebote del sol horneado.
	vec3 relleno = vec3(0.42, 0.45, 0.50) * cielo * (0.55 + 0.45 * clamp(wnor.y * 0.5 + 0.5, 0.0, 1.0));
	EMISSION = base * (relleno * relleno_cielo + color_rebote * UV.y * fuerza_rebote);
	if (depurar > 0) {
		ALBEDO = vec3(0.0); ROUGHNESS = 1.0; METALLIC = 0.0; AO = 1.0;
		EMISSION = depurar == 1 ? vec3(UV.x) : depurar == 2 ? COLOR.rgb * 4.0 : depurar == 3 ? wnor * 0.5 + 0.5 : vec3(float(id) / 8.0);
	}
}
