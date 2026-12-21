"""Encode the offline WebGL review with Blender's sequencer, without a grade."""
from pathlib import Path
import sys
import bpy

out, work = [Path(p).resolve() for p in sys.argv[sys.argv.index('--') + 1:]]
files = [work / 'frames' / f'{i:03}.png' for i in range(1, 241)]
assert all(p.is_file() for p in files)
s = bpy.context.scene
s.frame_start, s.frame_end = 1, len(files)
s.view_settings.view_transform = 'Standard'
s.view_settings.look = 'None'
r = s.render
r.fps = 24
r.fps_base = 1
r.resolution_x = 1920
r.resolution_y = 476
r.resolution_percentage = 100
r.dither_intensity = 0
r.image_settings.media_type = 'VIDEO'
r.image_settings.file_format = 'FFMPEG'
r.ffmpeg.format = 'MPEG4'
r.ffmpeg.codec = 'H264'
r.ffmpeg.constant_rate_factor = 'PERC_LOSSLESS'
r.ffmpeg.ffmpeg_preset = 'GOOD'
r.ffmpeg.audio_codec = 'NONE'
r.ffmpeg.gopsize = 24
r.filepath = str(out / 'A01.mp4')
r.use_file_extension = False
seq = s.sequence_editor_create()
strip = seq.strips.new_image('A01 | Camera', str(files[0]), 1, 1)
for p in files[1:]:
    strip.elements.append(p.name)
strip.frame_final_duration = len(files)
assert len(strip.elements) == 240
bpy.ops.render.render(animation=True)
print('ENCODED', r.filepath, Path(r.filepath).stat().st_size)
