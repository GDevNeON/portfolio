// Inspect A01 from the fixed source camera. Measure first-hit material runs,
// never the projected pigments. No colours, lights, normals or textures enter.
import {loadGeometry} from '../river/read.mjs'
import {raster} from './pigment.mjs'
import {Scene} from 'three'
import {crc32,deflateSync} from 'node:zlib'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'

function png(file,w,h,sample){
  const be=x=>{const b=Buffer.alloc(4);b.writeUInt32BE(x);return b}
  const chunk=(tag,data)=>{const b=Buffer.concat([Buffer.from(tag),data]);return Buffer.concat([be(data.length),b,be(crc32(b))])}
  const pixels=Buffer.alloc((w*3+1)*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const c=sample(x,y),k=y*(w*3+1)+x*3+1
    for(let i=0;i<3;i++)pixels[k+i]=Math.min(255,Math.max(0,Math.round(c[i])))
  }
  writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',Buffer.concat([be(w),be(h),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]))
}
const [file,out,...options]=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const scene=new Scene()
const {hash}=await loadGeometry(file,scene)
for(const o of scene.children)o.material.name=o.name.split(' ')[0]
scene.updateMatrixWorld()
const factor=2,W=1920*factor,H=476*factor
const {inv,material,categories}=raster(scene.children,{W,H,N:W*H,scale:factor/2})
const name=i=>categories[material[i]-1]??(inv[i]?'misc':'sky')
const index=(x,y)=>Math.floor(y*factor)*W+Math.floor(x*factor)
const depth=i=>1/inv[i]
function clay(x,y){
  const i=y*W+x,z=depth(i)
  if(!Number.isFinite(z))return [46,56,79]
  const tangent=k=>{
    const a=z-depth(i-k),b=depth(i+k)-z
    return (Math.abs(a)<Math.abs(b)?a:b)*945*factor/z
  }
  const a=tangent(1),b=tangent(W),c=1-(x+.5-W/2)*a/(945*factor)-(y+.5-H/2)*b/(945*factor)
  const light=(-.55*a-.68*b+.48*c)/Math.hypot(a,b,c)
  let shade=0
  for(const k of [-2,2,-2*W,2*W,-6*W,6*W,-6,6]){
    const d=(z-depth(i+k))/z
    if(d>.003)shade+=d<.024?7:12
  }
  const l=106+115*Math.max(-.54,light)-shade*.66
  return name(i)==='River'?[68,111,142]:[l*1.02,l,l*.95]
}
png(join(out,'relief.png'),W,H,clay)
for(const opt of options){
  const [row,x0,x1]=opt.split(',').map(Number)
  let last='',runs=[]
  for(let x=x0;x<=x1;x++){
    const i=index(x,row),d=depth(i),t=name(i)
    if(t!==last){runs.push(x+t.slice(0,3)+':'+Math.round(d));last=t}
  }
  console.log(row,runs.join(' '))
}

// Hand read on Enhanced/01..12 at their mosaic positions. Coordinates in
// 1920 x 476 units, half-open intervals. Multiple runs allow negative space.
// The window restricts a test to the object (other roofs also use Azure).
const checks=[]
function section(group,starts,ends,lo,hi,types,rows){
  for(const [y,...ranges] of rows){
    const target=[],visible=[]
    for(let x=starts*factor;x<ends*factor;x++){
      const u=(x+.5)/factor,i=index(u,y),d=depth(i)
      target.push(ranges.some((l,k)=>k%2===0&&u>=l&&u<ranges[k+1]))
      visible.push(d>lo&&d<hi&&(!types||types.includes(name(i))))
    }
    const span=mask=>{
      const a=mask.indexOf(true),b=mask.lastIndexOf(true)
      return a<0?null:[starts+a/factor,starts+(b+1)/factor]
    }
    const count=filter=>target.filter((t,i)=>filter(t,visible[i])).length/factor
    checks.push({group,y,target:ranges,outer:span(visible),hit:count((a,b)=>a&&b),
      extra:count((a,b)=>!a&&b),missing:count((a,b)=>a&&!b)})
  }
}
const masonry=['Azure','Limestone','Plaster','Glass','Copper','Masonry']
section('lantern',1650,1725,65,81,masonry,[[42,1677,1704],[58,1670,1701],[70,1668,1698]])
section('cupola',1590,1719,65,81,masonry,[[83,1658,1698],[90,1647,1704],[100,1636,1709],
  [110,1628,1712],[120,1621,1714],[129,1615,1714],[145,1611,1706],[160,1606,1701],[173,1602,1697]])
section('basilica',1712,1810,66,87,masonry,[[151,1760,1810],[158,1738,1810],[168,1719,1810],[180,1712,1804]])
// The beacon now stands on a separate rock at 126 m. Include the old site, too.
section('lighthouse',1280,1360,82,139,[...masonry,'Glow'],[[350,1334,1339],[358,1334,1339],[366,1333,1338]])
section('waterfall',728,842,93,112,['Glacier','Foam'],[[371,779,806],[380,779,803],[390,778,785,790,802],
  [400,777,784,789,800],[409,777,799]])
section('sail',100,245,21,28,['Cloth'],[[144,150,205]])
section('sail',100,382,21,28,['Cloth'],[[174,159,220],
  [217,171,247],[247,179,266],[316,191,316],[355,194,347],[382,194,370],[417,192,375],[456,181,371]])
section('channel',650,752,103,247,['River','Foam'],[[308,714,752],[316,706,752],[327,680,752],[336,676,752]])
section('farFan',1240,1510,299,620,['Glacier','Rock'],[[35,1370,1425],[69,1331,1432,1463,1474],[99,1326,1477],[145,1304,1493],[172,1290,1475]])
section('branch',1720,1870,40,69,['Bark'],[[23,1720,1748,1859,1870],[37,1720,1798,1867,1870],[54,1747,1864],[66,1784,1870]])
// Through the near overhang, rays reach rock or water beyond its back face.
// Keep the distant island separate from the city cliff behind it.
section('opening',870,920,111,180,null,[[364,887,901],[370,883,903],[378,884,907],
  [388,887,907],[398,890,909],[406,893,910],[414,894,905]])
section('island',739,931,168,201,['Rock','Leaves','Bark','Glacier','Foam','Grass'],[
  [261,879,885],[268,851,859,873,887],[275,839,901],[281,790,906],[286,774,906],
  [292,757,907],[298,748,904],[306,754,898],[316,773,888],[324,775,887]])
section('trail',1066,1127,110,150,['Limestone'],[[300,1082,1089],[303,1087,1094],[307,1081,1088],
  [314,1107,1114],[318,1104,1111],[322,1091,1100],[326,1089,1099],[331,1096,1106],[335,1098,1108]])
section('boulder',1096,1175,71,91,['Rock'],[[399,1130,1137],[403,1121,1146],[410,1116,1147],
  [415,1114,1155],[420,1114,1158],[425,1116,1157],[429,1126,1150]])
// Six blades radiate from the same folded outcrop in 08. Include the
// low beds between the bow and the bank. The nearby shelf is closer than
// the mineral contact. The open valley remains behind it.
section('blades',403,618,97,146,['Rock','Glacier'],[
  [253,403,446,459,471],[267,403,456,462,485],[285,403,496],
  [303,403,503],[316,403,512,526,543,566,582],[328,403,527,531,550,571,589],
  [340,403,534,541,561,569,595],[350,403,450,464,596],
  [363,403,593],[372,403,590],[382,410,578],[395,420,540],[405,414,517],[420,431,496]])
section('westBank',435,645,46,99,['Rock','Grass','Land','Limestone'],[
  [356,630,645],[365,605,645],[374,590,645],[383,573,645],[392,548,645],
  [401,524,645],[407,517,645],[414,523,645],[421,503,645],
  [430,483,645],[444,464,645],[453,466,645],[460,469,645],[470,452,645]])
section('gust',423,512,11,20,['Leaves'],[[268,454,466],[271,443,474],
  [274,454,479],[279,462,484],[283,464,488],[287,466,491],
  [292,469,494],[297,473,497],[302,477,500],[307,488,505]])
section('hillside',509,642,146,217,['Rock','Land'],[
  [270,509,642],[283,509,642],[296,509,642],[304,510,642],
  [314,517,526,538,566,577,642],[322,521,534,545,572,586,642],
  [331,525,532,550,564,590,641]])
// Terrace gardens, cliffs and mineral pools in 11. Measure the isolated
// stack only above the overlapping limestone, excluding the lighthouse.
section('stack',1300,1365,92,139,['Rock','Leaves'],[
  [373,1329,1339],[377,1329,1341],[381,1328,1343],[384,1327,1346],
  [388,1325,1347],[391,1323,1348],[394,1321,1348],[397,1321,1349]])
section('pools',1314,1405,75,112,['Foam','Glacier','Azure'],[
  [394,1366,1373],[397,1366,1388],[400,1359,1387],[403,1359,1393],
  [406,1351,1394],[409,1350,1390],[412,1352,1388],[415,1369,1389],
  [419,1369,1391],[422,1365,1393],[425,1366,1395],[430,1372,1400],
  [435,1354,1405],[440,1358,1405],[444,1343,1405],[449,1336,1405],[455,1338,1405]])
// Only inspect the outer contour up to x=1376. The rock at the
// front of the pools separates water from a lower moss-covered shelf.
section('headland',1295,1376,77,117,['Rock','Grass','Leaves','Limestone','Glacier','Azure','Foam'],[
  [406,1350,1376],[409,1335,1342,1350,1376],[412,1328,1376],
  [415,1319,1376],[418,1312,1376],[423,1312,1376],[429,1314,1376],
  [436,1316,1376],[442,1317,1376],[454,1319,1376]])
// The foreground roof peaks stand at different heights on the slope.
// Read the visible cobalt pitches only. Trees may occlude the eaves.
section('tiles',1396,1480,60,83,['Azure'],[
  [301,1465,1467],[305,1460,1470],[310,1453,1473],[314,1450,1467,1468,1475],
  [318,1409,1419,1449,1462,1471,1476],[322,1409,1423,1440,1446,1449,1457,1474,1477],
  [325,1408,1423,1437,1443,1449,1454],[328,1429,1434,1435,1440],
  [332,1427,1435,1446,1454],[336,1439,1449],[339,1437,1443]])
// Visible face of the stepping rock below the distant arch. Do not
// include the village or the lighthouse shelf in the foreground.
section('pier',1287,1401,142,192,['Rock','Masonry','Limestone','Leaves'],[
  [288,1296,1326,1337,1394],[292,1298,1397],[297,1303,1396],
  [302,1312,1391],[307,1320,1384],[313,1325,1380],[318,1326,1379],
  [323,1327,1378],[329,1331,1377],[336,1335,1376],
  [342,1340,1376],[347,1346,1369],[352,1347,1369],[357,1350,1368]])
const groups={}
for(const {group,hit,extra,missing} of checks){
  const v=groups[group]??={hit:0,extra:0,missing:0}
  v.hit+=hit;v.extra+=extra;v.missing+=missing
  v.iou=+(v.hit/(v.hit+v.extra+v.missing)).toFixed(4)
}
writeFileSync(join(out,'profiles.json'),JSON.stringify({hash,groups,checks},null,2)+'\n')
console.table(groups)
for(const [name,x,y,w,h] of [['beacon',1280,238,320,238],['blades',320,238,320,238],['tower',1560,0,360,366],['falls',640,238,320,238],['meadow',960,238,320,238],['sail',0,0,480,476],['coast',1200,202,400,274],['peaks',340,0,1150,302]]){
  png(join(out,name+'-clay.png'),w*factor,h*factor,(i,j)=>clay(i+x*factor,j+y*factor))
}
