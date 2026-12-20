# Blender scene review

## Double-click review on Windows

Open `Worlds-3D/index.html` in Edge. Keep the generated `offline/` directory beside it, along with the Cycles PNG files and `detail/`. The source entry `portfolio/tools/atelier/index.html` also reads the sibling Worlds-3D package when opened as a local file. The HTTP server continues to serve ES modules and raw meshes.

After changing the viewer or exporting new geometry, run these commands from the workspace root. The first command writes the viewer, local fonts, copies of the nine reference JPGs and gzip-compressed mesh scripts. Only the selected scene loads. Keep the generated files local. The second command blocks HTTP during the file tests, switches through all scenes and checks the HTTP entry with the local server running on port 4189.

```powershell
node portfolio/tools/atelier/offline.mjs Worlds-3D
node portfolio/tools/atelier/offline-proof.mjs Worlds-3D studio-work/offline-review
```

Run from the workspace containing the two sibling checkouts. Use the original local studies in `portfolio/art-source/revisions/source-fidelity-v2/` on this machine. These Blender inputs, owner references, review stills and generated scene files are local assets. Do not expect them in a fresh clone. Do not export the gallery with the release.

Tested with Blender 5.3.1, Cycles CPU and PowerShell 7. Choose a new output directory. The renderer writes its own files there.

```powershell
$blender = 'D:/LONG_WORKSPACE_PLS_DONT_TOUCH/LONG_APPS/Blender Foundation/Blender 5.3/blender.exe'
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P portfolio/tools/atelier/finish.py -- NewReview 100 16 1 3 4
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P portfolio/tools/atelier/finish.py -- NewReview 100 12 2 5 6 7 8 9
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P portfolio/tools/atelier/check.py -- NewReview
./portfolio/tools/atelier/compare.ps1 -Folder NewReview
```

The first numeric argument after the destination is resolution percentage. Values below 100 produce a front pilot only. The second is front samples per pixel. Remaining numbers select scenes. In Blender, the active survey camera preserves the original framing. Select the camera named `Inspection | offset` and make it active to inspect parallax. Use rendered shading for surface pigments and F12 for the compositor. Solid viewport shading omits material and light detail.

Finishing adds buried cuts, shadowed returns, weather volumes with textured extinction, local colour variation, ambient occlusion and a restrained highlight glow. All geometry and shader inputs live in the Blender file. No source JPG is read by the renderer. The corner detail keeps the underlying artist-defined shading. This is a stylized reconstruction, with some deliberately painted illumination. A single lateral view does not establish a continuous flight path, hidden surface coverage or production performance.

The comparison script reads the unmodified originals only for inspection. Each contact sheet contains three matched regions, source left, candidate right. A four-neighbor unsharp mask and 2× magnification apply symmetrically. The mask improves visibility and does not reconstruct missing information. `validation.json` records integrity checks, not artistic approval.

## Spatial review

Use **Xem khối** to examine the silhouettes, backs and contact points with a uniform neutral material. This temporarily disables grading and volume fog. Select it again to restore the previous setting. **Hậu kỳ** changes the optical pass on the same geometry. The three buttons above the viewport restore the original camera, a side camera and a reverse camera. Use 0 for the original view.

The reviewed local files were selected per scene. A01, A02 and A04 use the eighth pass. A03 and A08 use the seventh, A07 the fifth, A05 and A09 the ninth, and A06 the eleventh. The modelling script includes the latest changes to shared materials. Subsequent runs can differ from the reviewed files. Use original/edited Blender hashes from the audit for identification. Do not overwrite a reviewed revision by rebuilding in place.

The lighting pass above is an intermediate. Build the nine source studies with `finish.py -- NewReview 100 12 1 2 3 4 5 6 7 8 9`. A new invocation with one number works for an individual revision. Then from the same parent directory, with Blender set as above, use

```powershell
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P portfolio/tools/atelier/space.py -- NewReview NewSpace final 1 2 3 4 5 6 7 8 9
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P portfolio/tools/atelier/check.py -- NewSpace
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P portfolio/tools/atelier/export_space.py -- NewSpace A01 A02 A03 A04 A05 A06 A07 A08 A09
./portfolio/tools/atelier/compare.ps1 -Folder NewSpace
node portfolio/tools/atelier/publish-local.mjs NewSpace
node portfolio/tools/atelier/serve.mjs NewSpace 4189
```

Inspect every render and the three matched crops at 2×. Verify the surface behind each original silhouette from multiple viewpoints. Edges with two incident faces can still belong to disconnected or intersecting objects. Additional structure and landscape beyond a single reference photograph are reconstructions. The source imagery is never placed on the geometry.

The export consists of local binary triangle meshes with a small JSON index, one file pair per scene. Each object stores little-endian positions (3 float32), pigment (4 uint8, square-root encoding), then triangle indices (3 uint32). The viewer renders real geometry and supports free orbit, zoom, pan and raycast pivot selection. It approximates the material graphs with a real-time shader. The Hậu kỳ toggle compares the geometry before and after the optical pass. That pass reads live depth and colour, integrates through the exported Cycles ellipsoids, approximates crevice shading and applies the recorded colour and glow settings. Noise, sampling, light transport and the glare kernel differ from Cycles. Use the separate Cycles links for final still review. All runtime dependencies come from the installed Three package and the local fonts. Only serve this on loopback. No dependency on a CDN or an uploaded model.
