param(
  [Parameter(Mandatory)][string]$Reference,
  [Parameter(Mandatory)][string[]]$Renders,
  [Parameter(Mandatory)][string]$Out
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
# Local contrast, independent of absolute brightness. No image registration.
if(-not ('ValeStrokes' -as [type])){
  Add-Type -ReferencedAssemblies ([Drawing.Bitmap].Assembly.Location),([Drawing.Color].Assembly.Location) -TypeDefinition @"
using System;
using System.Drawing;
public static class ValeStrokes {
  public static double[] Luma(Bitmap image) {
    if(image.Width!=1920 || (image.Height!=476 && image.Height!=477))
      throw new ArgumentException("Expected source frame or Playwright capture");
    double[] a=new double[1920*476];
    for(int y=0;y<476;y++) for(int x=0;x<1920;x++){
      var c=image.GetPixel(x,y);
      a[y*1920+x]=.2126*c.R+.7152*c.G+.0722*c.B;
    }
    return a;
  }
  public static double[] Compare(double[] a,double[] b,int n) {
    double aa=0,ab=0,bb=0,total=0,luma=0;
    int x0=n%6*320,y0=n/6*238;
    for(int y=y0+2;y<y0+236;y++)for(int x=x0+2;x<x0+318;x++) {
      int i=y*1920+x;
      double ax=a[i+1]-a[i-1],ay=a[i+1920]-a[i-1920];
      double bx=b[i+1]-b[i-1],by=b[i+1920]-b[i-1920];
      aa+=ax*ax+ay*ay; ab+=ax*bx+ay*by;bb+=bx*bx+by*by;
      total++;luma+=Math.Abs(a[i]-b[i]);
    }
    return new double[]{ab/Math.Sqrt(Math.Max(aa*bb,1e-10)),Math.Sqrt(bb/total),Math.Sqrt(aa/total),luma/total};
  }
}
"@
}
function Read-Luma([string]$File){
  $bitmap=[Drawing.Bitmap]::new((Resolve-Path -LiteralPath $File).Path)
  try{ return ,([ValeStrokes]::Luma($bitmap)) }finally{$bitmap.Dispose()}
}
$target=Read-Luma $Reference
$runs=foreach($file in $Renders){
  $render=Read-Luma $file
  $values=foreach($n in 0..11){
    $q=[ValeStrokes]::Compare($target,$render,$n)
    [pscustomobject]@{tile=('{0:D2}' -f ($n+1));cosine=[Math]::Round($q[0],5);gradientRms=[Math]::Round($q[1],3);referenceRms=[Math]::Round($q[2],3);lumaMAE=[Math]::Round($q[3],3)}
  }
  [ordered]@{file=$file;sha256=(Get-FileHash -LiteralPath $file).Hash;meanCosine=[Math]::Round(($values.cosine|Measure-Object -Average).Average,5);tiles=$values}
}
[ordered]@{
  reference=(Get-FileHash -LiteralPath $Reference).Hash
  method='Cosine between luminance gradient fields using two-pixel central differences within each tile, excluding a two-pixel border. Equal tile mean. First 476 rows for the 477-row browser capture. No view alignment. In-sample appearance diagnostic only.'
  runs=@($runs)
}|ConvertTo-Json -Depth 7|Set-Content -LiteralPath $Out -Encoding utf8NoBOM
