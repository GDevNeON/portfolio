# Local inspection only. Zoom and apply the same mild unsharp mask to both views.
param([string]$Folder='Atelier-Phase01',[int[]]$Scenes=1..9)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$manifest=(Get-Content portfolio/src/foundation/config/source-manifest.json -Raw|ConvertFrom-Json).sources | Sort-Object sourceId
$regions=@{
  1=@(602,9,300,185, 1698,158,220,205, 1155,207,283,124)
  2=@(241,546,162,210, 190,685,165,171, 318,832,105,140)
  3=@(440,765,226,215, 405,297,206,211, 396,586,215,176)
  4=@(397,391,288,188, 643,850,290,218, 470,1580,222,200)
  5=@(739,360,230,145, 321,402,231,116, 295,69,251,154)
  6=@(709,385,250,153, 486,89,202,207, 488,462,237,210)
  7=@(449,78,292,220, 426,690,301,160, 738,249,286,178)
  8=@(1245,376,305,213, 331,300,282,232, 859,123,216,186)
  9=@(1384,737,214,172, 524,345,269,203, 1534,791,185,142)
}
$dest=Join-Path (Resolve-Path $Folder) 'detail'
New-Item -Path $dest -ItemType Directory -Force | Out-Null
foreach($num in $Scenes){
  $rec=$manifest[$num-1]
  $id=$rec.sourceId
  $board=[System.Drawing.Bitmap]::new(1240,1440)
  $g=[System.Drawing.Graphics]::FromImage($board)
  $g.Clear([System.Drawing.Color]::FromArgb(20,22,28))
  $g.InterpolationMode='HighQualityBicubic'
  $column=0
  foreach($file in "portfolio-planning/sketches/resources/$($rec.filename)","$Folder/$id.png"){
    $img=[System.Drawing.Bitmap]::new((Resolve-Path $file).Path)
    if ($img.Width -ne $rec.width -or $img.Height -ne $rec.height){throw "Unexpected dimensions $file"}
    foreach($row in 0..2){
      $start=$row*4
      $x,$y,$w,$h=$regions[$num][$start..($start+3)]
      $crop=$img.Clone([System.Drawing.Rectangle]::new($x,$y,$w,$h),[System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
      $sharpen=$crop.Clone()
      $pixels=[System.Drawing.Rectangle]::new(0,0,$w,$h)
      $buf=$sharpen.LockBits($pixels,'ReadWrite','Format24bppRgb')
      $stride=$buf.Stride
      $a=[byte[]]::new($stride*$h)
      [Runtime.InteropServices.Marshal]::Copy($buf.Scan0,$a,0,$a.Length)
      $b=$a.Clone()
      for($j=1;$j -lt $h-1;$j++){
        $end=$stride*$j+3*$w-3
        for($p=$stride*$j+3;$p -lt $end;$p++){
          $value=1.64*$a[$p]-.16*($a[($p-3)]+$a[($p+3)]+$a[($p-$stride)]+$a[($p+$stride)])
          $b[$p]=[math]::Clamp($value,0.0,255.0)
        }
      }
      [Runtime.InteropServices.Marshal]::Copy($b,0,$buf.Scan0,$b.Length)
      $sharpen.UnlockBits($buf)
      $g.DrawImage($sharpen,[int](620*$column+310-$w),[int](480*$row+240-$h),2*$w,2*$h)
      $crop.Dispose()
      $sharpen.Dispose()
    }
    $img.Dispose()
    $column++
  }
  $board.Save("$dest/$id.png")
  $g.Dispose()
  $board.Dispose()
  Write-Output "$id 3 regions at 2x"
}
