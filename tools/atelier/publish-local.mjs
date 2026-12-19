// Verify local review media before making it available to the private preview.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { appRoot, evidenceRoot, findPlanningRoot } from '../../scripts/foundation-paths.mjs'
const folder=path.resolve(process.argv[2] || '../Worlds-3D')
const phase=path.dirname(evidenceRoot())
const read=async file=>JSON.parse(await readFile(file,'utf8'))
const hash=async file=>createHash('sha256').update(await readFile(file)).digest('hex')
const media=path.join(appRoot,'public/foundation/review')
const root=path.join(media,'studies')
const manifest=await read(path.join(appRoot,'src/foundation/config/source-manifest.json'))
const verification=await read(path.join(folder,'validation.json'))
const credits=await read(path.join(appRoot,'src/foundation/art/credits.json'))
assert.equal(verification.scenes.length,9)
assert.equal(credits.length,9)
const rows=[]
const queue=['# Đối chiếu chín cảnh · Phase 1','',
  'Duyệt từng cảnh theo thứ tự hành trình. A01 là chuẩn ánh sáng và vật liệu. Long đã duyệt bố cục cũ. Mặt khuất được dựng suy đoán từ một góc gốc, cần xem trực tiếp trước khi chốt chi tiết.',
  '', 'Mở [trình xoay 3D](http://127.0.0.1:4189/) để kiểm tra khối. Trong [bảng đối chiếu](http://127.0.0.1:4175/foundation.html?scene=A01#art-review), chọn góc gốc để phóng đồng bộ. Mở Đề xuất và góp ý để ghi vùng trên cặp ảnh đề xuất và xuất bản nháp. Ghi rõ mã cảnh, góc Blender và chi tiết cần sửa trong nhận xét. Phiếu không tự tạo quyết định duyệt.',
  '', 'Hai clip thử vật liệu thuộc lab. Mỗi cảnh có ba ảnh Cycles riêng. Ô render chạy trong hành trình và clip production vẫn để trống.','']
for (const file of manifest.sources) {
  const id=file.sourceId
  const record=await read(path.join(appRoot,'src/foundation/art/dossiers',id+'.json'))
  const original=path.join(findPlanningRoot(),'sketches/resources',file.filename)
  assert.equal(await hash(original),file.sha256)
  assert.equal(await hash(path.join(media,'sources',file.filename)),file.sha256)
  const credit=credits.find(row=>row.sourceId===id)
  assert.equal(credit.sha256,file.sha256)
  assert.equal(credit.filename,file.filename)
  for (const key of ['title','creditedArtist','sourceUrl','permission']) {
    assert.equal(record.credit[key],credit[key])
    assert.equal(credit[key],file[key])
  }
  assert.equal(record.sourceHash,file.sha256)
  assert.equal(record.sceneId,id)
  assert.ok(record.checklist.length>=7 && record.checklist.every(text=>text.length>20))
  assert.equal(record.views.length,3)
  assert.ok(record.views.every(row=>row.render===null && row.clip===null))
  const info=verification.scenes.find(row=>row.scene===id)
  const mesh=await read(path.join(folder,id+'.mesh.json'))
  assert.equal(info.blendSha256,await hash(path.join(folder,id+'.blend')))
  assert.equal(mesh.blendHash,info.blendSha256)
  assert.equal(mesh.geometryHash,await hash(path.join(folder,id+'.mesh')))
  assert.equal(info.boundariesAfter,0)
  assert.equal(mesh.fog.length, info.atmosphericVolumes)
  assert.ok(mesh.grade.strength>0 && mesh.grade.saturation>0)
  assert.ok(mesh.objects.every(o=>o.points>0 && o.triangles>0))
  assert.equal(mesh.objects.length + mesh.fog.length,info.meshes)
  const proposals=record.extensionProposals.flatMap(row=>[row.media,row.before]).filter(Boolean)
  assert.equal(proposals.length,4)
  const files={}
  for (const name of proposals) files[name]=await hash(path.join(appRoot,'public',name))
  const stills=Object.keys(info.files)
  assert.equal(stills.length,3)
  for (const name of stills) assert.equal(await hash(path.join(folder,name)),info.files[name].sha256)
  const issue=record.reviewIssues[0]
  rows.push({id,filename:file.filename,sourceHash:file.sha256,checklist:record.checklist,exceptions:record.exceptions,
    studies:info.files,geometryHash:mesh.geometryHash,blendHash:mesh.blendHash,
    meshIndexHash:await hash(path.join(folder,id+'.mesh.json')),
    geometryBytes:mesh.bytes,triangles:mesh.objects.reduce((n,o)=>n+o.triangles,0),
    grade:mesh.grade,volumes:mesh.fog.length,
    detailSheet:await hash(path.join(folder,'detail',id+'.png')),proposals:files,
    production:record.views.map(({kind,render,clip})=>({kind,render,clip})),credit:record.credit,
    approval:record.approval,issue})
  queue.push('## '+id+' · '+record.filename,'',issue.comment,'',
    '[Xoay cảnh](http://127.0.0.1:4189/?scene='+id+') · [So ảnh](http://127.0.0.1:4175/foundation.html?scene='+id+'#art-review) · [Blender](../../../Worlds-3D/'+id+'.blend) · [Ba vùng 2×](../../../Worlds-3D/detail/'+id+'.png) · [JPG](../../sketches/resources/'+encodeURIComponent(file.filename)+')','',
    'Phiếu `'+issue.id+'` · '+proposals.map(name=>'['+path.basename(name,'.png')+'](../../../portfolio/public'+name+')').join(' · '),'',
    'Quyết định cần ghi cho '+id+' là duyệt chi tiết bản Blender này hoặc nêu vùng cần sửa. Mặt khuất và phần mở rộng có quyết định riêng.', '',
    ...record.exceptions.map(text=>'- '+text),'')
}
assert.equal(rows.length,9)
await mkdir(root,{recursive:true})
for (const row of rows) for (const name of Object.keys(row.studies)) {
  const target=path.join(root,name)
  if(await hash(target).catch(()=>null)!==row.studies[name].sha256) await copyFile(path.join(folder,name),target)
  assert.equal(await hash(target),row.studies[name].sha256)
}
await writeFile(path.join(evidenceRoot(),'dossier-audit.json'),JSON.stringify({generatedAt:new Date().toISOString(),rows},null,2)+'\n')
await writeFile(path.join(phase,'01-ART-REVIEW-QUEUE.md'),queue.join('\n').trimEnd()+'\n')
console.log(rows.length,'sources, 36 proposals, 27 studies and 9 mesh exports verified')
