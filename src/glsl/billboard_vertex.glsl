#version 300 es

uniform int u_offset;

in vec2 a_pos;    // Has grid point position
in vec2 a_tex_coord; // zoom info is on the x coordinate
in lowp float a_geom; // Has corner info
uniform lowp float u_bb_size;
uniform vec2 u_viewport;
uniform lowp float u_zoom;
uniform lowp float u_bb_width;  // Normalized by texture width
uniform lowp float u_bb_height; // Normalized by texture height
uniform highp float u_bb_mag_bin_size;
uniform highp float u_bb_mag_wrap;
uniform int u_rotate_with_map;
uniform int u_sh_flip;

uniform sampler2D u_rot_sampler;

out highp vec2 v_tex_coord;
#ifdef COLORMAP
out highp float v_mag;
#endif

mat2 rotationZMatrix(float angle) {
    float s = sin(angle);
    float c = cos(angle);

    return mat2( c,  s,
                -s,  c);
}

const float WORLD_TILE_SIZE = 512.0;

void main() {
    float globe_width = 1.;
    vec2 globe_offset = vec2(globe_width * float(u_offset), 0.);

    highp float min_zoom = floor(a_tex_coord.x);
    lowp float corner = a_geom;

    vec2 data_texcoord = a_tex_coord;
    data_texcoord.x = fract(data_texcoord.x);

    highp float u = get_field_value_u(data_texcoord);
    highp float v = get_field_value_v(data_texcoord);
    highp float rot = texture(u_rot_sampler, data_texcoord).r;

    // u == -0 causes MacOS to flip the barb 180 degrees from what it should be
    if (u == -0.) u = 0.;

    lowp float bb_aspect = u_bb_width / u_bb_height;
    lowp float ang = (abs(u) < 1e-6 && abs(v) < 1e-6) ? 0. : atan(v, u) - 3.141592654 / 2.0;
    highp float mag = length(vec2(u, v));

    if ((isnan(u_missing_u) && isnan(u) || u == u_missing_u) || (isnan(u_missing_v) && isnan(v) || v == u_missing_v)) {
        min_zoom = 99.;
    }

#ifdef COLORMAP
    v_mag = mag;
#endif
    mag = floor(mag / u_bb_mag_bin_size + 0.5) * u_bb_mag_bin_size;

    vec2 offset = vec2(0.0, 0.0);
    vec2 texcoord = vec2(0.0, 0.0);

    bool is_sh = a_pos.y > 0.5;
    lowp float offset_sign = bool(u_sh_flip) && is_sh ? -1. : 1.;
    
    if (u_zoom >= min_zoom) {
        // Subtracting a small number off of u_bb_mag_wrap fixes (I think) a precision issue on some GPUs
        vec2 tex_loc = vec2(mod(mag, u_bb_mag_wrap - 1e-5) / u_bb_mag_bin_size * u_bb_width, floor(mag / (u_bb_mag_wrap - 1e-5)) * u_bb_height);

        if (corner < 0.5) {
            offset = vec2(offset_sign * -u_bb_size, u_bb_size);
            texcoord = tex_loc;
        }
        else if (corner < 1.5) {
            offset = vec2(offset_sign * u_bb_size, u_bb_size);
            texcoord = tex_loc + vec2(u_bb_width, 0.0);
        }
        else if (corner < 2.5) {
            offset = vec2(offset_sign * -u_bb_size, -u_bb_size * (2. / bb_aspect - 1.));
            texcoord = tex_loc + vec2(0.0, u_bb_height);
        }
        else if (corner < 3.5) {
            offset = vec2(offset_sign * u_bb_size, -u_bb_size * (2. / bb_aspect - 1.));
            texcoord = tex_loc + vec2(u_bb_width, u_bb_height);
        }

        mat2 barb_rotation = rotationZMatrix(ang - rot);
        offset = barb_rotation * offset;
    }

    float mercator_per_pixel = 1.0 / (WORLD_TILE_SIZE * exp2(u_zoom));
    vec2 world_xy = a_pos.xy + globe_offset + offset * mercator_per_pixel * vec2(0.65, -0.65);
    vec4 ground_clip = projectTile(world_xy);

    vec4 pivot_pos = projectTile(a_pos.xy + globe_offset);
    vec2 ndc_offset = vec2(2. / u_viewport.x, 2. / u_viewport.y) * offset * 1.35;
    vec4 billboard_clip = pivot_pos;
    billboard_clip.xy += ndc_offset * pivot_pos.w;

    gl_Position = mix(billboard_clip, ground_clip, float(u_rotate_with_map));
    v_tex_coord = texcoord;
}