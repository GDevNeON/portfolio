param(
    [ValidateSet('prepare','infer','check','mesh','render','review','all')][string]$Step='all',
    [string]$Blender='D:/LONG_WORKSPACE_PLS_DONT_TOUCH/LONG_APPS/Blender Foundation/Blender 5.3/blender.exe',
    [string]$Work='studio-work/HY-A01',
    [string]$Atelier='Worlds-3D/Atelier-Phase01'
)
$ErrorActionPreference='Stop'
$env:PYTHONUTF8='1'
$env:PYTHONDONTWRITEBYTECODE='1'
$env:OPENBLAS_NUM_THREADS='1'
$env:OMP_NUM_THREADS='4'
$env:MKL_NUM_THREADS='4'
$env:UV_CACHE_DIR=Join-Path (Get-Location) "$Work/uv-cache"
$env:HF_HOME=Join-Path (Get-Location) "$Work/hfcache"
$env:UV_HTTP_TIMEOUT='180'
$kit=Join-Path $PSScriptRoot '..'
$py="$Work/env/Scripts/python.exe"
$out="$Atelier/A01-HY"
$opts=@('-b','--factory-startup','--disable-autoexec','--python-exit-code','1','-P',"$PSScriptRoot/blender.py",'--',$Work,$out)
function Assert-HYStep([string]$Name) {
    if($LASTEXITCODE -ne 0){throw "Check $Name ($LASTEXITCODE)"}
}
if($Step -in 'prepare','all'){
    if(!(Test-Path $py)){
        uv venv --python 3.12 "$Work/env"
        Assert-HYStep 'Python'
    }
    uv pip install --python $py -r "$PSScriptRoot/requirements.txt"
    Assert-HYStep 'packages'
    & $py "$PSScriptRoot/fetch.py" $Work --weights
    Assert-HYStep 'Tencent files'
}
if($Step -in 'infer','all'){
    & $py -u "$PSScriptRoot/infer.py" $Work
    Assert-HYStep 'WorldMirror 2.0'
}
if($Step -in 'check','all'){
    & $py "$PSScriptRoot/compatibility.py" $Work
    Assert-HYStep 'HY-World 2.0 compatibility'
    [System.IO.Directory]::CreateDirectory((Join-Path (Get-Location) $out)) | Out-Null
    Copy-Item -LiteralPath "$Work/compatibility.json" -Destination "$out/compatibility.json"
}
if($Step -in 'mesh','all'){
    & node "$PSScriptRoot/zbuffer.mjs" "$Atelier/A01" "$Work/atelier-probe"
    Assert-HYStep 'original closed Atelier geometry'
    & $py "$PSScriptRoot/fuse.py" $Work
    Assert-HYStep 'crop alignment'
    & $py "$PSScriptRoot/fit.py" $Work $Atelier
    Assert-HYStep 'volumetric fit'
    & $Blender @opts --mesh *> "$Work/build.log"
    Assert-HYStep 'Blender build.log'
    & node "$kit/mesh-survey.mjs" $out "$out/survey.json" A01
    Assert-HYStep 'mesh survey'
    & $py "$PSScriptRoot/volumes.py" $out "$out/volumes.json"
    Assert-HYStep 'solid volumes'
    & node "$PSScriptRoot/zbuffer.mjs" $out "$Work/hy-probe"
    Assert-HYStep 'HY geometry'
}
if($Step -in 'render','all'){
    & $Blender @opts --render *> "$Work/render.log"
    Assert-HYStep 'Cycles render.log'
    & $Blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$PSScriptRoot/rear.py" -- $Work $out *> "$Work/rear.log"
    Assert-HYStep 'Cycles rear.log'
}
if($Step -in 'review','all'){
    & node "$PSScriptRoot/zbuffer.mjs" "$Atelier/A01-Mira" "$Work/mira-probe"
    Assert-HYStep 'Mira geometry'
    & $py "$PSScriptRoot/measure.py" $Work $Atelier
    Assert-HYStep 'comparison'
    & $py "$PSScriptRoot/proof.py" $Work $Atelier
    Assert-HYStep 'proof boards'
    & node "$kit/offline.mjs" $out --atelier-a01 --hy-world
    Assert-HYStep 'offline package'
    & node "$kit/inlay/inspect.mjs" $out "$Work/browser"
    Assert-HYStep 'WebGL'
    & $py "$PSScriptRoot/audit.py" $Work $Atelier
    Assert-HYStep 'artifact hashes'
}
