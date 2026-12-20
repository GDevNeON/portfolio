# River camera study

Work from the parent workspace containing portfolio. Use a fresh output directory. This is a study of one exterior, separate from the portfolio entry point. Builds use the existing Node packages, Blender 5.3 and Edge.

```powershell
$src = 'portfolio/tools/atelier'
$out = 'studio-work/river-rebuild'
$blender = (Get-Command blender.exe).Source
node "$src/river/pack.mjs" $out
node "$src/realism/clearance.mjs" "$out/clearance.json" "$out/River.glb"
node "$src/river/sweep.mjs" $out
node "$src/river/coverage.mjs" $out
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$src/river/cycles.py" -- $out 1440 18 955 475 236 0 333
& $blender -b --factory-startup --disable-autoexec "$out/River.blend" --python-exit-code 1 -P "$src/river/check.py"
node "$src/river/build.mjs" $out
node "$src/realism/proof.mjs" "$out/index.html" "$out/web" 0 100 163 236 290 333 375 475 545 690 815 955 1000
node "$src/realism/compare.mjs" "$out/index.html" "$out/web"
node "$src/realism/compare.mjs" "$out/index.html" "$out/control" large
```

Use the absolute path to Blender if absent from PATH. The Cycles parameters after the output directory are width, maximum adaptive samples and a list of camera keys in thousandths of the path. The file stores all 13 cameras. A CPU render is intentional. Keep the 3D and browser tests sequential on memory-limited machines.

The GLB uses metres, Y up, embedded PNGs and EXT_mesh_gpu_instancing with the optional per-instance _COLOR_0 attribute. The Python and Node readers support this specific writer's layout. The Blender conversion expands instances, rotates axes, packs images and keeps separate cameras and material groups. Blender and Three shade the same geometry differently. The offline viewer decompresses the GLB from a sibling script and checks its hash before decoding it. Keep index.html, river-data.js, valley.js, spectral.css, OFL.txt and the rendered frames together.

The fixed curve, manual motion and screen coverage are independent tests. Clearance checks an inflated bound on every cubic interval. Manual movement includes the near-plane corners within a swept sphere on ordinary displays. Sweep tests challenge six targeted motions and 26 lateral moves. Coverage counts projections including hidden surfaces. A triangle smaller than one pixel in one camera may be important in other views. The large-batch control changes only spatial grouping for the browser experiment. Frame times include a synchronous pixel readback. Neither screenshots nor automated checks establish artistic approval.
