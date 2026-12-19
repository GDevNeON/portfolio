# Blender scene review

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
