# A02 · Mira-Scene và Blender

Bản dựng riêng từ crystal-salt-cave.jpg. Hai thành phần chạy trực tiếp từ Mira-Scene là process_case trong 4_estimate_floor.py và GeometryPlacementBackend trong utils/scene_placement.py. Dùng [bản upstream cố định](https://github.com/VAST-AI-Research/Mira-Scene/tree/ddfe6de1d2ed1d23745b8852d70fcd515693d856), giữ LICENSE trong thư mục làm việc. Không yêu cầu khóa API.

## Giới hạn

Đây là bản kết hợp. Không chạy SAM 3, mạng Mira-CCM, SAM 3D, TRELLIS.2 hoặc dịch vụ sinh môi trường. Dùng Depth Anything V2 Small trên CPU, mặt nạ nền và các đường bao do người dựng xác định. Blender dùng khối có mặt bên, mặt đáy và mặt khuất. Màu lấy từ ảnh gốc được gán vào đỉnh một lần, kết hợp vật liệu và ánh sáng. Dùng lại lữ hành, đá tiền cảnh, đá vụn và vòm trời từ A02 Atelier. Không có tấm phông ảnh hay texture chiếu theo camera. Vị trí khuất là ước lượng. Bản xem trên máy nằm ngoài gói phát hành.

## Tái lập

Chạy tại thư mục cha của portfolio với Python 3.14, uv, Blender 5.3.1 và môi trường Node sẵn có. Đặt bộ Depth Anything V2 Small và đầu ra hiệu chỉnh theo [nghiên cứu A02](../../../../portfolio-planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/01-A02-IMAGE-TO-3D.md). Dùng thư mục mới. Tệp gốc Atelier và các bộ đệm nằm ngoài Git.

~~~powershell
$tool='portfolio/tools/atelier/mira'
$kit='portfolio/tools/atelier'
$study='studio-work/A02-depth-study'
$work='studio-work/Mira-replay'
$prior='Worlds-3D/Atelier-Phase01/A02'
$dest="$work/output"
$py="$study/env/Scripts/python.exe"
$b='D:/LONG_WORKSPACE_PLS_DONT_TOUCH/LONG_APPS/Blender Foundation/Blender 5.3/blender.exe'
$a=@('-b','--factory-startup','--disable-autoexec','--python-exit-code','1')
$env:PYTHONUTF8=1
$env:PYTHONDONTWRITEBYTECODE=1
$env:OPENBLAS_NUM_THREADS=1
uv pip install --python $py -r "$tool/requirements.txt"
& $py "$tool/upstream.py" $work
& $py "$tool/floor.py" $work $study
& $py "$tool/assemble.py" $work $prior
& $b @a -P "$tool/blender.py" -- $work $dest --preview
& $b @a -P "$tool/verify.py" -- $work $dest
node "$kit/mesh-survey.mjs" $dest "$dest/survey.json" A02
node "$kit/offline.mjs" $dest --atelier-a02 --mira
& $b @a "$dest/A02.blend" -P "$tool/stills.py" -- $dest --cuda
node "$kit/inlay/inspect.mjs" $dest "$work/browser"
node "$kit/salt/review.mjs" $dest "$work/browser/review.json"
& $py "$tool/compare.py" $prior $dest
& $py "$tool/receipt.py" $work $prior $dest "$work/browser"
~~~

## Đọc kết quả

- floor.py tạo bản đồ điểm theo hệ camera OpenGL. Trong vùng cát, trộn nghịch đảo độ sâu từ hình học camera 70% và ước lượng mạng đã hiệu chỉnh 30%. Nghiêng dọc và độ cao lấy từ mặt phẳng Mira, giữ đường ngang cân bằng.
- assemble.py đặt hướng đứng Blender theo Z, đổi sang Y cho Mira. Mỗi đường bao có nhiều tiết diện. Độ sâu mạng điều chỉnh vị trí từng khối trong giới hạn nhằm giữ khe sâu. Mặt khuất nhận màu khoáng và màu suy từ đỉnh gần nhất. Các tiếp xúc được kiểm trên mặt phẳng, chưa xét toàn bộ gợn cát.
- verify.py mở lại tệp đã lưu, kiểm cạnh, tam giác và đoạn trượt camera rồi xuất hình học. Chỉ số hộp bao giao nhau dùng để rà soát. Chưa kết luận mọi khối đều không xuyên nhau.
- compare.py đo chênh lệch màu tại góc gốc. Chỉ số này phụ thuộc màu tham chiếu đã gán và không chứng minh hình học chính xác. Kiểm thêm góc lệch, chế độ khối và bản Cycles.
