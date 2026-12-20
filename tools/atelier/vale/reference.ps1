# Measure the actual source files and the single source view, without feeding images into the scene.
param([string]$Folder,[string]$Out,[string]$Web,[string[]]$Scenes)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
if(-not ('ToneSurvey' -as [type])){
Add-Type -TypeDefinition @'
using System;
public static class ToneSurvey {
 public static double[] Stats(byte[] b,int stride,int x,int y,int w,int h){
  var hist=new int[256];double r=0,g=0,blue=0,hi=0,lo=0,s=0,edges=0;
  for(int j=y;j<y+h;j++){
   double prev=0;
   for(int i=x;i<x+w;i++){
    int k=j*stride+i*3;
    double v=.2126*b[k+2]+.7152*b[k+1]+.0722*b[k];
    r+=b[k+2];g+=b[k+1];blue+=b[k];
    int c=(int)Math.Round(v);hist[c]++;s+=v;
    if(i>x)edges+=Math.Abs(v-prev);
    prev=v;
    if(c>=210)hi++;
    if(c<=8)lo++;
   }
  }
  double n=w*h;
  int q(double p){int a=0;for(int k=0;k<256;k++){a+=hist[k];if(a>=n*p)return k;}return 255;}
  var output=new double[]{s/n,q(.05),q(.50),q(.95),100*hi/n,100*lo/n,r/n,g/n,blue/n,edges/(n-h)};
  return Array.ConvertAll(output,v=>Math.Round(v,3));
 }
}
'@
}
function Measure-Frame($file,$frame){
 $im=[Drawing.Bitmap]::new((Resolve-Path -LiteralPath $file).Path)
 try{
  if(!$frame){$frame=@(0,0,$im.Width,$im.Height)}
  $x,$y,$w,$h=$frame
  $buf=$im.LockBits([Drawing.Rectangle]::new($x,$y,$w,$h),'ReadOnly','Format24bppRgb')
  try{
   $b=[byte[]]::new($buf.Stride*$h)
   [Runtime.InteropServices.Marshal]::Copy($buf.Scan0,$b,0,$b.Length)
   $cells=foreach($j in 0..3){foreach($i in 0..5){
    $l=[int]($w*$i/6);$t=[int]($h*$j/4)
    [ToneSurvey]::Stats($b,$buf.Stride,$l,$t,([int]($w*($i+1)/6)-$l),([int]($h*($j+1)/4)-$t))[0]
   }}
   [ordered]@{frame=$frame;stats=[ToneSurvey]::Stats($b,$buf.Stride,0,0,$w,$h);cells=$cells}
  }finally{$im.UnlockBits($buf)}
 }finally{$im.Dispose()}
}
function Compare-Zones($target,$image){
 $err=for($i=0;$i -lt 24;$i++){[math]::Abs($target.cells[$i]-$image.cells[$i])}
 $image.zoneMAE=[math]::Round(($err|Measure-Object -Average).Average,3)
 $image
}
$rows=foreach($rec in ((Get-Content portfolio/src/foundation/config/source-manifest.json -Raw|ConvertFrom-Json).sources|Sort-Object sourceId)){
 $id=$rec.sourceId
 if($Scenes -and $id -notin $Scenes){continue}
 $src="portfolio-planning/sketches/resources/$($rec.filename)"
 if((Get-FileHash -LiteralPath $src).Hash -ne $rec.sha256){throw $id}
 $ref=Measure-Frame $src
 $cycle=Compare-Zones $ref (Measure-Frame "$Folder/$id/$id.png")
 $row=[ordered]@{id=$id;source=$ref;cycles=$cycle}
 if($Web){
  $w,$h=(Get-Content "$Web/$id.json" -Raw|ConvertFrom-Json).frame
  $row.webgl=Compare-Zones $ref (Measure-Frame "$Web/$id.png" @([int][Math]::Ceiling((1366-$w)/2),[int][Math]::Ceiling((693-$h)/2),[int][Math]::Floor($w),[int][Math]::Floor($h)))
 }
 $row
}
[ordered]@{method='sRGB code luma, Rec.709 weights. 6 columns by 4 rows from top left, equal weight per zone. Mean absolute difference of zone means measures broad lighting only. Edge differences depend on resolution.';fields=@('mean','p05','p50','p95','percentAbove209','percentBelow9','meanRed','meanGreen','meanBlue','horizontalDifference');rows=@($rows)}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $Out -Encoding utf8NoBOM
