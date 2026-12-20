param(
  [Parameter(Mandatory)][string]$Render,
  [Parameter(Mandatory)][string]$Out,
  [string]$Original=(Join-Path $PSScriptRoot '../../../../portfolio-planning/sketches/resources/young-qin-10re.jpg'),
  [string]$Tiles
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
# Disjoint 320x238 tiles. Report absolute sRGB error at native size and
# over 16x14 blocks, to separate local texture from composition and tone.
if (-not ('ValeComparison' -as [type])) {
  Add-Type -ReferencedAssemblies ([Drawing.Bitmap].Assembly.Location),([Drawing.Color].Assembly.Location) -TypeDefinition @'
using System;
using System.Drawing;
public static class ValeComparison {
  public static double[] Measure(Bitmap a, Bitmap b, int x, int y) {
    double detail=0, broad=0, dr=0,dg=0,db=0;
    for(int j=y;j<y+238;j+=14) for(int i=x;i<x+320;i+=16) {
      int r=0,g=0,k=0;
      for(int v=j;v<j+14;v++) for(int u=i;u<i+16;u++) {
        Color s=a.GetPixel(u,v), t=b.GetPixel(u,v);
        int red=t.R-s.R, green=t.G-s.G, blue=t.B-s.B;
        detail+=Math.Abs(red)+Math.Abs(green)+Math.Abs(blue);
        r+=red;g+=green;k+=blue;
      }
      broad+=Math.Abs(r)+Math.Abs(g)+Math.Abs(k);
      dr+=r;dg+=g;db+=k;
    }
    const double N=320*238;
    return new[]{detail/(3*N),broad/(3*N),dr/N,dg/N,db/N};
  }
}
'@
}
$src=[Drawing.Bitmap]::new((Resolve-Path $Original).Path)
$img=[Drawing.Bitmap]::new((Resolve-Path $Render).Path)
try{
  foreach($bitmap in @($src,$img)){
    if($bitmap.Width -ne 1920 -or $bitmap.Height -ne 476){throw 'Expected 1920x476 without padding'}
  }
  if($Tiles){[IO.Directory]::CreateDirectory([IO.Path]::GetFullPath($Tiles)) | Out-Null}
  $rows=foreach($n in 0..11){
    $x=320*($n%6)
    $y=238*[int][math]::Floor($n/6)
    $id='{0:D2}' -f ($n+1)
    $vals=[ValeComparison]::Measure($src,$img,$x,$y) | ForEach-Object {[math]::Round($_,3)}
    if($Tiles){
      $crop=$img.Clone([Drawing.Rectangle]::new($x,$y,320,238),$img.PixelFormat)
      try{$crop.Save([IO.Path]::GetFullPath("$Tiles/$id.png"),[Drawing.Imaging.ImageFormat]::Png)}
      finally{$crop.Dispose()}
    }
    [pscustomobject]@{tile=$id;mae=$vals[0];blockMAE=$vals[1];biasRGB=$vals[2..4]}
  }
  [ordered]@{
    sourceSHA256=(Get-FileHash $Original).Hash
    renderSHA256=(Get-FileHash $Render).Hash
    mae=[Math]::Round(($rows|Measure-Object mae -Average).Average,3)
    blockMAE=[Math]::Round(($rows|Measure-Object blockMAE -Average).Average,3)
    tiles=$rows
  } | ConvertTo-Json -Depth 6 | Set-Content $Out -Encoding UTF8
}finally{$src.Dispose();$img.Dispose()}
