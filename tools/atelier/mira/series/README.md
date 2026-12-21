# Công cụ dựng từ khối Atelier đã có

Đọc [quy trình cho agent](../AGENT-GUIDE.md) trước. Đây là phần mở rộng của [A02 Mira](../README.md) cho các cảnh đã có khối gốc tốt. Dùng các tệp cục bộ tại thư mục cha của portfolio. Tránh ghi đè bản duyệt. Với thư mục đã tồn tại, đổi đường dẫn đầu ra hoặc sao lưu trước khi chạy lại.

## Dữ liệu và giới hạn

- A03 dùng mặt nạ đồng cỏ thủ công, biến đổi độ sâu theo camera Atelier, mặt phẳng RANSAC và quan hệ đỡ Mira. Blender chiếu từng gốc xuống gờ đá bằng tia thẳng đứng. Các rễ nằm ngoài mặt đỡ được loại.
- A01 chạy sau A03–A09. Dùng đúng bản đã bỏ cờ. valley.py thêm bốn nhóm khối tách riêng, gồm dòng nước bám mặt hồ, gờ đá, lề đường và đèn lan can. Dùng lại vật liệu của đối tượng đỡ và chỉnh màu đá, trời, ánh sáng xiên. Kiểm tra riêng các cạnh biên của A01. Không ghi đè A01 Atelier. Một cụm có thể gồm nhiều khối kín.
- Với A05, A06, A08 và A09, margins.py lấy mẫu từ máy quay lệch rồi dò tia tới tam giác đỡ để mọc thêm cây cỏ. A09 có một đoạn đường nối ở mép phải. A06 và A09 giữ màu vòm trời từ tệp nguồn để tránh in bóng vật thể khi đổi góc. Xem trường `carvings` trong verified.json. Các nhóm này được dựng riêng trong Blender, ngoài các cụm do Mira đặt trong `additions`.
- Đầu ra mỗi cảnh có hai góc nhìn, ba ảnh Cycles, bảng đối chiếu, dữ liệu mesh, tệp Blender, trình xem và biên bản. Xem verified.json để biết nhóm đã chia lưới và số lượng khối bổ sung. Mỗi delivery.json ghi mã băm và các vùng ảnh có thị sai đo được.
- Các cảnh khác dùng điểm lấy mẫu từ mặt trên của một hoặc hai bậc địa hình đã chọn. Tại điểm có dữ liệu, hiệu chỉnh nghịch đảo độ sâu tương đối theo camera nguồn. Trộn 20% sai lệch sâu đã giới hạn ở ±3% để tránh làm phẳng địa hình. Mặt đỡ cục bộ đôi khi nghiêng, đặc biệt ở ban công A07. Không suy ra nền chung của cả thế giới.
- Chạy trực tiếp process_case và GeometryPlacementBackend của Mira-Scene. Khớp lại vị trí mỗi cụm với điểm trên mesh sau khi đặt. Giữ nguyên hệ trục, thấu kính, khoảng cách camera, nhóm đối tượng và chất liệu có sẵn. Blender chia chi tiết các vùng đã chọn, loại tam giác không diện tích và pha màu tuyến tính lấy mẫu tại đỉnh. Bộ kiểm che khuất dựa trên độ sâu đỉnh gần nhất, nên một số viền có thể lem. Loại vùng chữ ở chân ảnh A08 và góc phải dưới A09. A01 giữ bản đã duyệt làm nguồn và loại vùng trái, mép trời khỏi bước truyền màu.
- Đây là cấu hình lai cho GTX 1050 4 GB. Chỉ hai mô-đun hình học chạy từ Mira. Dùng Depth Anything V2 Small, không chạy Mira-CCM, SAM 3D hay TRELLIS.2. Render CUDA khi có thể. Đọc renders.json để biết backend thực tế. Không coi số khối được đặt là kiểm chứng mọi giao cắt.
- Các chi tiết bổ sung là khối kín. Tệp nguồn có thể chứa mặt hở, nhất là vải, bụi nước, vòm trời và lá. Ghi riêng cạnh biên, sai chiều, cạnh nhiều hơn hai mặt và tam giác suy biến. Chỉ đo khoảng hở trên đoạn nối hai máy quay. So 12 vùng là đánh giá tại góc nguồn. Mỗi ảnh so sánh được thu vừa ô. Không dùng sai khác màu để nghiệm thu 3D.

## Chạy

Dùng môi trường và bộ trọng số đã kiểm trong hướng dẫn A02. PowerShell dưới đây minh họa cách tái lập trong thư mục làm việc mới. Đặt bản sao thư mục Sources và A01 Atelier đã duyệt dưới $base trước khi chạy. Tệp A01.blend gốc phải có SHA-256 57569c24f114eb79338046fc6044f114e1995bed3e9808f74b3f841cd58cae63.

~~~powershell
$tool='portfolio/tools/atelier/mira'
$series="$tool/series"
$base='studio-work/replay/Atelier'
$work='studio-work/replay/Mira-Series'
$wind='studio-work/replay/Mira-A03'
$model='studio-work/A02-depth-study/small.onnx'
$py='studio-work/A02-depth-study/env/Scripts/python.exe'
$b='D:/LONG_WORKSPACE_PLS_DONT_TOUCH/LONG_APPS/Blender Foundation/Blender 5.3/blender.exe'
$a=@('-b','--factory-startup','--disable-autoexec','--python-exit-code','1')
$env:OPENBLAS_NUM_THREADS=1
$env:PYTHONUTF8=1
$env:PYTHONDONTWRITEBYTECODE=1
& $py "$tool/upstream.py" $wind
& $py "$tool/upstream.py" $work
& $b @a -P "$series/survey.py" -- $work $base A03 A04 A05 A06 A07 A08 A09 A01
& $py "$tool/wind/fit.py" $wind $model
& $b @a -P "$series/support.py" -- $work $base A04 A05 A06 A07 A08 A09 A01
& $py "$series/fit.py" $work $model A04 A05 A06 A07 A08 A09
$stages=@('mesh','stills','review')
$common=@{Blender=$b;Work=$work;Atelier=$base}
foreach($step in $stages){ & "$series/run.ps1" @common -Scenes A03,A04,A05,A06,A07,A08,A09 -Step $step }
& $py "$series/fit.py" $work $model A01
foreach($step in $stages){ & "$series/run.ps1" @common -Scenes A01 -Step $step }
& $py "$series/proof.py" $work $base A03 A04
& $py "$series/proof.py" $work $base A05 A06 A07
& $py "$series/proof.py" $work $base A08 A09
& $py "$series/proof.py" $work $base A01
# Bảng chung cần thêm bản sao A02-Mira/A02.png đã tạm duyệt trong $base.
& $py "$series/proof.py" $work $base
~~~

Kiểm tra mã thoát sau từng lệnh. Nếu cần dựng lại một cảnh, chạy riêng mã đó. Khi thay đổi hình học, chạy lại cả ba bước mesh, stills và review. Để kiểm lại bản vừa xuất mà không mở trình duyệt lần nữa, chạy `& $py "$series/review.py" $work $base A03 A04 A05 A06 A07 A08 A09 A01`. Bước này kiểm ảnh nguồn và bản lưu, thời gian ảnh Cycles, các tệp chụp WebGL, khả năng khôi phục và lưới. Nó ghi lại delivery.json và bảng 12 vùng. Chạy trong thư mục dựng gốc để giữ mốc thời gian tệp.

Kiểm tra bằng mắt hai góc, chế độ khối, ảnh lớn và các vùng có thị sai mạnh. Lưu bằng chứng trong kho kế hoạch, không đưa trọng số, bộ đệm hoặc bản dựng nặng vào Git.
