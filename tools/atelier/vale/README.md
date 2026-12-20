# Chín cảnh theo ảnh gốc

Mỗi mô-đun A01–A09 sinh một thế giới theo mét với trục đứng Y và một camera phối cảnh. Hình học nằm trong GLB, kể cả cây cỏ, màng cánh, thác và mây khối. Blender chuyển trục đứng sang Z khi đọc GLB. Ảnh gốc chỉ dùng để bố trí và so sánh. Phía khuất, tỉ lệ và khoảng cách giữa các vật là ước lượng.

## Dựng lại một cảnh

Chạy từ thư mục chứa portfolio, dùng Node và các gói sẵn trong ứng dụng, Blender 5.3, Edge hoặc Chrome. Dùng thư mục xuất mới. Ví dụ với A04.

```powershell
$code = 'portfolio/tools/atelier'
$blender = (Get-Command blender.exe).Source
$id = 'A04'
$work = "studio-work/rebuild/$id"
$width = ((Get-Content portfolio/src/foundation/config/source-manifest.json -Raw | ConvertFrom-Json).sources | Where-Object sourceId -eq $id).width
node "$code/river/pack.mjs" $work $id
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$code/river/cycles.py" -- $work $width 14 0
& $blender -b --factory-startup --disable-autoexec "$work/$id.blend" --python-exit-code 1 -P "$code/river/check.py"
node "$code/river/sweep.mjs" $work $id
node "$code/vale/build.mjs" studio-work/review $work
node "$code/vale/proof.mjs" studio-work/review studio-work/browser
```

Tham số cuối của cycles.py luôn là 0 cho A01–A09. Chỉ có camera gốc. build.mjs nhận thêm các thư mục đã kiểm tra để đóng gói nhiều cảnh cùng lúc. Thứ tự chọn theo mã. Các PNG nằm cùng thư mục với tệp Blender của từng cảnh. Dùng compare.ps1 với bản sao PNG đặt chung một thư mục khi cần so chi tiết với ảnh gốc.

## Kiểm tra

- check.py mở lại tệp Blender, so chỉ số mặt, mẫu vị trí, dữ liệu ảnh đã đóng gói, camera, tỉ lệ và cấu hình Cycles.
- sweep.mjs tính quãng di chuyển được phép, sau đó so khoảng cách đoạn đã đi với các tam giác trong GLB. A07 có thêm đường nhắm thẳng vào thân khí cầu. Kết quả chỉ bao phủ các lần thử này.
- proof.mjs mở file URL ngoại tuyến, chụp góc duy nhất của từng cảnh và kiểm tra tỉ lệ, vị trí máy, hướng nhìn, mã băm hình học và lỗi trình duyệt.
- Màu, bóng, sương và phản chiếu WebGL xấp xỉ Cycles. Chế độ Khối giữ nước và bầu trời. Bộ xem chỉ vẽ lại khi có thao tác hoặc thay đổi kích thước. Chưa đo tốc độ đường bay điện ảnh.
