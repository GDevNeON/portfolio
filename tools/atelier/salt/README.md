# A02 · Hang tinh thể

[Mở 3D](../../../../Worlds-3D/Atelier-Phase01/A02/index.html) · [Blender](../../../../Worlds-3D/Atelier-Phase01/A02/A02.blend) · [12 cặp đối chiếu](../../../../Worlds-3D/Atelier-Phase01/A02/detail/A02.png)

Dựng riêng A02 từ nguồn Atelier đã kiểm SHA-256. Ảnh gốc dọc 600 × 1200 có hai vách cam, khoảng trời hẹp, tinh thể nghiêng màu lam ngọc và lữ hành áo đỏ phía trước khe tối. Giữ tiêu cự 28,2 mm, hai vị trí camera và khung dọc. Mục tiêu là cảnh tĩnh để duyệt trên máy tính, khoảng một triệu tam giác. Không dùng ảnh tham chiếu trong vật liệu. Độ sâu phía khuất được suy dựng.

## Tái lập

Chạy PowerShell ở thư mục chứa portfolio, portfolio-planning và Worlds-3D. Dùng Blender 5.3.1, Node cùng phụ thuộc sẵn có của portfolio và Edge. Bỏ --cuda để dùng CPU. Chọn thư mục mới để bảo toàn bản đang duyệt. Tệp Blender và bộ xem lớn nằm ngoài hai kho Git.

~~~powershell
$b = 'D:/LONG_WORKSPACE_PLS_DONT_TOUCH/LONG_APPS/Blender Foundation/Blender 5.3/blender.exe'
$a = @('-b','--factory-startup','--disable-autoexec','--python-exit-code','1')
$src = 'Worlds-3D/Atelier-Phase01/Sources/A02.blend'
$kit = 'portfolio/tools/atelier'
$lab = "$kit/salt"
$work = 'studio-work/A02-rebuild'
$out = "$work/review"
& $b @a $src -P "$lab/build.py" -- "$work/model"
& $b @a "$work/model/A02.blend" -P "$lab/light.py" -- $out
& $b @a -P "$kit/inlay/check.py" -- $out $src
node "$kit/mesh-survey.mjs" $out "$out/survey.json" A02
& $b @a "$out/A02.blend" -P "$lab/render.py" -- "$out/A02.png" 600 16 --cuda
& $b @a "$out/A02.blend" -P "$lab/render.py" -- "$out/A02-offset.png" 600 12 --offset
& $b @a "$out/A02.blend" -P "$lab/render.py" -- "$out/A02-2400.png" 1200 14 --cuda
node "$kit/offline.mjs" $out --atelier-a02
node "$kit/inlay/inspect.mjs" $out "$work/browser"
node "$lab/review.mjs" $out "$work/browser/review.json"
~~~

## Kiểm chứng

- forms.py dựng tiết diện cho 40 gờ bị xẹp, bổ sung tinh thể song sinh, vết nứt, sỏi và nếp áo. Các cụm liên kết với lưới nguồn bằng tọa độ thế giới. Mẫu vật liệu giữ một phần màu vẽ Atelier, phối với Principled BSDF, vân nổi, khúc xạ và nắng xiên.
- verified.json kiểm tên, dữ liệu, vị trí, camera, cạnh và chiều mặt. survey.json đo tam giác suy biến và hình dạng tam giác. Số tam giác mảnh gồm cả đường khoáng và gờ vát. Các phép kiểm không loại trừ mọi trường hợp tự cắt.
- Trình xem lấy vị trí, chỉ số, màu đỉnh và pháp tuyến từ Blender. Ánh sáng WebGL gần đúng. Dùng góc gốc và góc lệch để duyệt. Chưa kiểm đường bay tự do ngoài đoạn nối hai camera.
- review.mjs đo dịch chuyển ngang theo sai số màu tuyệt đối nhỏ nhất trong ba vùng 600 × 1200, kiểm từng ô bản 2× với render kích thước gốc và đặt cạnh ảnh tham chiếu. Kết quả trong delivery.json. Cần Long duyệt mức khớp với tranh.
