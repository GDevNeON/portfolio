# A01 · Atelier

Bản Long chọn là ảnh số 3, tháp bên phải, thung lũng sáng, bỏ cờ. Mở [trình xem](../../../../Worlds-3D/Atelier-Phase01/A01/index.html) hoặc [file Blender](../../../../Worlds-3D/Atelier-Phase01/A01/A01.blend). Bản duyệt chỉ dùng A01 trong bộ Atelier đã đối chiếu với `validation.json`. Giữ riêng các nguồn A01–A09. 12 ảnh trong planning chỉ dùng cho bảng kiểm.

## Tái lập trên Windows

Chạy ở thư mục chứa `portfolio`, `portfolio-planning` và `Worlds-3D`. Dùng Blender 5.3.1 và các gói Node đã có của dự án. Chọn thư mục thử mới để tránh ghi đè bản đã duyệt. Đầu vào và đầu ra dung lượng lớn nằm trên máy dựng. Các thư mục này không đi kèm bản sao Git mới.

```powershell
$b = 'D:/LONG_WORKSPACE_PLS_DONT_TOUCH/LONG_APPS/Blender Foundation/Blender 5.3/blender.exe'
$src = 'Worlds-3D/Atelier-Phase01/Sources'
$kit = 'portfolio/tools/atelier'
$ref = 'portfolio-planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/evidence/a01-grid/Enhanced'
$out = 'studio-work/atelier-check'
$argsBlender = @('-b','--factory-startup','--disable-autoexec','--python-exit-code','1')
& $b @argsBlender -P "$kit/inlay/catalog.py" -- $src "$out/nine.json"
& $b @argsBlender "$src/A01.blend" -P "$kit/inlay/refine.py" -- "$out/model" 9 100 --save --build
& $b @argsBlender "$out/model/A01.blend" -P "$kit/inlay/daylight.py" -- "$out/A01" 100 32 --save
& $b @argsBlender -P "$kit/inlay/check.py" -- "$out/A01" "$src/A01.blend" --offset
& $b @argsBlender "$out/A01/A01.blend" -P "$kit/inlay/large.py" -- "$out/A01/A01-3840.png" 20
node "$kit/mesh-survey.mjs" "$out/A01" "$out/A01/survey.json" A01
node "$kit/offline.mjs" "$out/A01" --atelier-a01
node "$kit/inlay/contact.mjs" "$out/A01" $ref "$out/pairs"
node "$kit/inlay/inspect.mjs" "$out/A01" "$out/browser"
```

## Cách đọc bản dựng

- `refine.py` kiểm nguồn SHA-256 rồi chỉnh mesh theo tên nhóm. Chi tiết mới nằm trên chính các đối tượng của Atelier. Hai camera gốc giữ nguyên vị trí, hướng nhìn và tiêu cự. Có thể dùng `Inspection | offset` để so góc lệch.
- `hydrology.py` phân bố lại các hàng đỉnh theo chiều dài sông. Mặt sau bờ có tiết diện cong, chân trụ được hạ xuống lòng sông. `foundations.py` bổ sung móng đá theo vị trí kiến trúc. Vị trí, cao độ và phần khuất đều là ước lượng tạo hình.
- `daylight.py` tạo ánh nắng, vật liệu Principled, vân nổi trong không gian vật thể, vùng ẩm và mặt nước có phản xạ. Vẫn pha một phần sắc độ vẽ sẵn của Atelier. Tùy chọn `--neutral` tắt sương và hậu kỳ cho lượt kiểm sáng. Thêm `--side` để đổi hướng nắng. Dùng thư mục riêng cho mỗi lần thử.
- `check.py` so tên, dữ liệu, ma trận, tiêu cự, vật liệu và trạng thái hiển thị của các đối tượng gốc. Kiểm từng cạnh, chiều mặt và khoảng trống trên đoạn thẳng giữa hai camera. Biên dưới dùng hộp bao từng tam giác và bán kính bao bốn góc mặt phẳng gần. Kết quả này chưa bao gồm đường bay khác, tự cắt giữa các khối, va chạm động hoặc nghiệm thu hiệu năng.
- Trình xem ngoại tuyến dùng bộ đệm lưới, màu đỉnh và pháp tuyến lấy trực tiếp từ Blender. Bóng nắng cố định được dựng lại từ hình học. Mô phỏng phản xạ, sương và màu trên web khác Cycles. Ảnh gốc và ảnh kết xuất chỉ mở bằng các liên kết đối chiếu.
