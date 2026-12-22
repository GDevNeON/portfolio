# Thử dựng A01 bằng HY-World 2.0

Dùng [WorldMirror 2.0 của Tencent](https://github.com/Tencent-Hunyuan/HY-World-2.0/tree/df9988efb87bfc0f4947eb3889411cf957478b06/hyworld2/worldrecon) để khảo sát chi tiết mặt nhìn thấy của A01. Nguồn là một tranh 1920 × 476. Thử nghiệm chỉ dùng mô-đun tái dựng. Bỏ qua HY-Pano, WorldNav, WorldStereo và huấn luyện Gaussian Splatting. Xem [quy trình sinh thế giới](https://github.com/Tencent-Hunyuan/HY-World-2.0/blob/main/hyworld2/worldgen/README.md), [trọng số](https://huggingface.co/tencent/HY-World-2.0/tree/d78a16c91c7a56488894a1c8de4f5c7cc28aa8b0/HY-WorldMirror-2.0) và [điều khoản Tencent](https://huggingface.co/tencent/HY-World-2.0/blob/main/License.txt).

## Tương thích HY-World 2.0

Đã chạy bốn lượt thực trên Windows 11, Python 3.12, PyTorch 2.8.0+cpu và RAM 16 GB. Đây là bản thích nghi cho riêng WorldMirror 2.0. Bộ cài chuẩn [Tencent](https://github.com/Tencent-Hunyuan/HY-World-2.0/blob/df9988efb87bfc0f4947eb3889411cf957478b06/requirements.txt) ghi PyTorch 2.7.1. Tencent khuyến nghị CUDA 12.8 và Python 3.11 trở lên cho bộ công cụ. GTX 1050 4 GB dành cho Blender Cycles qua CUDA. Tệp trọng số đầy đủ 5.053.553.272 byte lớn hơn VRAM. Chạy mô hình qua CPU, tắt BF16 và đầu Gaussian. Không kiểm chứng đường chạy GPU nguyên bản, tạo panorama, mở rộng đa góc, huấn luyện 3DGS hoặc khả năng nhập ngược .blend vào HY-World.

compatibility.py đối chiếu mã nguồn và cấu hình với các bản cố định, kiểm tra băm trọng số và tập kết quả của bốn lượt. Có 1.478 tensor vật lý cho phần bật và 48 tên tham chiếu dùng chung. infer.py kiểm tên, kích thước, kiểu F32 và nạp nghiêm ngặt 1.526 mục. Không cần tài khoản hoặc tải ảnh A01 lên dịch vụ.

## Tái lập trên máy

Dùng PowerShell tại thư mục cha của hai kho. Cần Blender 5.3, Python 3.12 x64, uv, curl.exe, Node, các thư viện dự án, phông Segoe UI và trình duyệt đã cấu hình. Dành dung lượng trên ổ dữ liệu cho tệp trọng số 5,05 GB, thư viện và đầu ra. Ảnh gốc ở portfolio-planning/sketches/resources và bản sao trong public/foundation/review/sources. Đặt bản sao A01, A01-Mira và A02-Mira dưới thư mục Atelier dùng cho lần thử. Tập lệnh chỉ ghi vào A01-HY. Đổi thư mục làm việc và đầu ra khi cần giữ cả lần thử trước.

~~~powershell
$runner='portfolio/tools/atelier/hy/run.ps1'
$run=@{Work='studio-work/replay-HY'; Atelier='studio-work/replay-HY/Atelier'}
& $runner @run -Step prepare
& $runner @run -Step infer
& $runner @run -Step check
& $runner @run -Step mesh
& $runner @run -Step render
& $runner @run -Step review
~~~

Mỗi bước kiểm mã thoát. Nếu đường truyền mất kết nối khi tải trọng số, chạy lại prepare để nối tiếp. Đường dẫn của lần thử đầu là studio-work/HY-A01 và Worlds-3D/Atelier-Phase01/A01-HY. Tệp .blend độc lập. Điểm thô của bộ dự đoán tọa độ nằm trong A01-WorldMirror.ply với đơn vị riêng của mô hình. Trình xem và ảnh Cycles dùng cùng một bộ khối dựng trong Blender. Tệp điểm chỉ dùng để đối chiếu với dữ liệu gốc của mô hình.

## Phương pháp

1. fetch.py lấy phần tái dựng tại phiên bản cố định, so từng mã Git blob và kiểm SHA-256 tệp safetensors. infer.py tạo bản sao cục bộ có chú thích thay đổi để dùng CPU. Bỏ phụ thuộc gsplat và Flash Attention ở các nhánh không dùng, giữ phép chú ý FP32 của PyTorch. Khởi tạo trên meta, đọc trọng số qua ánh xạ tệp chỉ đọc. Nạp nghiêm ngặt mọi tensor cho bộ biến đổi, camera, điểm, độ sâu và pháp tuyến. Giữ tệp gốc và giấy phép tại máy.
2. Chạy một lượt toàn cảnh 1344 × 336 cùng ba vùng 784 × 476 chồng lấn. Ba vùng đều lấy từ cùng một ảnh. Cung cấp tiêu cự quy đổi 1240 px và tâm quang học theo camera duyệt A01. Mô hình tự ước lượng nội tại riêng, có thể lệch giá trị đầu vào. Dùng camera Atelier cố định khi dựng và đo cả hai bản. Không nạp độ sâu, vật thể hoặc ảnh kết xuất của Mira vào mô hình.
3. fuse.py giữ độ sâu toàn cảnh, lấy thêm sai khác cục bộ ở những vùng chồng lấn trong miền log độ sâu. Giới hạn hiệu chỉnh và giảm ảnh hưởng vùng thiếu tin cậy. Cân trung vị dải chung với A01 Atelier số 3, tỉ lệ tương đối trong không gian Blender.
4. fit.py dùng giao điểm tia với các khối A01 Atelier để đặt mốc trong không gian. Bỏ vùng cờ x < 448 cùng các khối khí quyển khỏi phép khớp. Từ độ sâu, pháp tuyến, độ tin cậy và sai khác so với các mốc, tính trường dịch chuyển XYZ ở ba mức tỉ lệ. Nội suy trường này trong thể tích. Cả mặt trước và mặt khuất của mọi khối cùng nhận một phép biến đổi theo tọa độ thế giới. Thuộc tính HY shift lưu độ dài dịch chuyển mỗi đỉnh. Giữ bản gốc và các biến thể đã duyệt nguyên vẹn.
5. solids.py dùng các vị trí có độ cong và độ dốc cao trên dữ liệu WorldMirror để đặt tinh thể, gờ đá, dải cỏ, chồi cây, tháp con, men mái, vòm cổng, tia thác và gợn nước. architecture.py thay thân tháp cũ bằng các vòng tròn đủ chu vi, 16 nhịp cửa và mái lợp theo hàng. Thay cầu cũ bằng cầu ba vòm có trụ, lòng vòm và gờ xây ở cả hai mặt. Cụm đá bazan đứng riêng dưới chân cầu. Dựng tiết diện kín, chân, vành, đỉnh và mặt khuất bằng hình học Blender. Mặt khuất là giả định tạo hình vì chỉ có một ảnh. Không tạo lưới từ điểm ảnh, tấm cắt theo hình, vật liệu alpha hay vật thể quay theo máy ảnh. Không gắn đám mây điểm vào scene.
6. blender.py dùng bộ khối, máy quay và vật liệu A01 Atelier số 3. Phối màu tham chiếu ở các đỉnh khớp đúng vật thể và độ sâu. Đỉnh khuất giữ màu vật liệu riêng. Thêm nắng viền. Định hướng lại từng thành phần kín và dựng lại các viên đá bị xoắn bằng bao lồi của chính chúng. Mở lại .blend, kiểm lưới, xuất WebGL từ đúng dữ liệu đó. Kết xuất Cycles bằng 14 mẫu góc gốc, 9 mẫu góc lệch và 10 mẫu ảnh 2×. volumes.py tính thể tích có dấu cho từng thành phần liên thông. rear.py chỉ đổi vật liệu và máy quay trong bộ nhớ, tách tháp và cầu để kiểm tra mặt sau.
7. zbuffer.mjs đo trực tiếp lưới xuất ra ở 1920 × 476. Mỗi điểm ảnh dùng tia đi qua tâm, kiểm hai phía tam giác, bỏ các tam giác cắt mặt phẳng gần hoặc xa. Đếm tam giác thấy tại ít nhất một tâm điểm ảnh. Bỏ màu, hiệu ứng thể tích và độ trong suốt khi so mặt. Tỉ lệ bề mặt mới tính trên các điểm góc lệch chiếu vào khung gốc, nằm sau độ sâu lớn nhất của ô 3 × 3 hơn 3%. Phần suy ra cũng được tính. Tỉ lệ này đo thay đổi theo góc máy, không đo độ đúng của mặt khuất.
8. measure.py so ảnh Cycles ở góc gốc trên dải x từ 448 đến 1919 để loại ảnh hưởng cờ. Đo SSIM độ chói, sai khác màu tuyệt đối và F1 cạnh Sobel với dung sai 2 px. Màu đỉnh pha từ tranh có lợi ở góc gốc. So thêm hình khối và góc lệch trước khi chọn bản. Đối chiếu thêm clayEdgeF1 từ ảnh xám với một nguồn sáng chung để hạn chế ảnh hưởng của màu. Chỉ số này vẫn phụ thuộc vào hướng chiếu sáng. Số tam giác phụ thuộc cách lấy mẫu. Chỉ số hiện diện vật thể thứ hai phụ thuộc cách chia đối tượng.

## Bàn giao

Mở compare/A01-comparison.png, compare/A01-crops.png, compare/A01-shape.png và compare/A01-orbit.png. Xem số liệu trong comparison.json, các cạnh biên trong verified.json, thể tích trong volumes.json và mã băm trong delivery.json. audit.py kiểm cả dữ liệu nén trong trình xem và khả năng khôi phục WebGL. Kết quả này dành cho thử nghiệm cục bộ A01. Giữ nguyên A01 Atelier số 3 và A02 Mira. Không đưa nguồn Tencent, trọng số, thư mục môi trường hoặc tệp dựng lớn vào Git.
