# Dựng một cảnh từ tranh gốc · Mira-Scene và Blender

Long tạm duyệt A02 Mira. Dùng [bản A02](README.md) làm mốc kỹ thuật. Từng cảnh cần duyệt riêng. Không lấy bố cục, kích thước hay số lượng mesh của hang tinh thể làm chuẩn cho cảnh khác.

## Khi nhận cảnh

1. Đọc HANDOFF.json, STATE.md và 01-ART-REVIEW-QUEUE.md trong kho portfolio-planning bên cạnh. Chọn đúng mã cảnh Long chỉ định. Giữ nguyên mọi bản đã duyệt, cả tạm duyệt. Làm inline, không gọi agent khác. Nếu Long giao một loạt cảnh, kiểm riêng từng cảnh theo [quy trình hàng loạt](series/README.md).
2. Mở ảnh gốc trong sketches/resources, so với Sources/<mã>.png và góc lệch. Kiểm SHA-256 ảnh với src/foundation/config/source-manifest.json. Lưu SHA-256 của .blend nguồn trước khi làm. Dùng studio-work/Mira-<mã> để thử, Worlds-3D/Atelier-Phase01/<mã>-Mira để bàn giao. Không ghi đè Sources hay bản cũ.
3. Dùng skill Blender về môi trường, ghép cảnh, vật liệu và kiểm tra hình ảnh. Đo khung hình, tiêu cự theo pixel, chiều cao mắt, đường chân trời, điểm tiếp đất, khoảng trống quanh nhân vật, hướng sáng, chiều gió và các lớp sâu. Ghi rõ phần nào suy ra từ một góc.

## Dựng và kiểm

1. Chạy Depth Anything V2 Small ONNX cục bộ trên CPU. Dùng upstream.py để lấy hai mô-đun Mira-Scene đã ghim và kiểm mã tệp. Giữ bản quyền đi kèm. Trên GTX 1050 4 GB dùng hình học Mira cùng Blender. Ghi đúng những bước đã chạy. Không gửi ảnh lên dịch vụ ngoài.
2. Khoanh phần nền nhìn thấy. Loại người, vực, mặt nước và mặt đứng. Hiệu chỉnh độ sâu tương đối theo camera và điểm chuẩn riêng. Tạo camera_pts_map.npy cùng valid_mask.npy theo OpenGL, chạy process_case trong 4_estimate_floor.py. So mặt phẳng với chân người và nền có sẵn. Với địa hình bậc thang, mặt phẳng chỉ dùng cho bậc đã chọn.
3. Nếu có khối gốc tốt, giữ hình học và vật liệu có giá trị. Phần thiếu dùng đường bao, nhiều tiết diện, mặt bên và đáy. Tạo scene_graph.json cho các vật thực sự cần đỡ. Đổi Z-up sang Y-up bằng (x,z,-y), chạy GeometryPlacementBackend, đổi ngược rồi kiểm tiếp xúc trên mặt địa hình thật. Hộp bao giao nhau chỉ là gợi ý kiểm.
4. Lấy màu từ tranh tại đỉnh nhìn thấy, dùng kiểm tra che khuất để tránh in bóng người lên nền. Pha với màu vật liệu. Giữ màu dự phòng cho mặt khuất. Không đặt tranh làm phông, không chiếu texture bám camera. Xem cả chế độ khối lẫn góc lệch. Sửa lỗ, vệt kéo, sai tỉ lệ và vật lơ lửng trước khi render lớn.
5. Lưu .blend độc lập, mở lại bằng Blender. Kiểm cạnh, hướng mặt, tam giác suy biến và khoảng hở camera. Phân biệt khối kín với lá, vải hoặc hiệu ứng hở được kế thừa. Xuất cùng mesh sang WebGL. Kiểm hash giữa bản lưu, dữ liệu xuất và trình xem.
6. Render Cycles bằng CUDA, khử nhiễu CPU. Nếu thiếu bộ nhớ, giải phóng dữ liệu giữa các lượt hoặc chuyển CPU. Chụp góc gốc, góc lệch và góc gốc gấp đôi kích thước. Chọn vùng gần, giữa và xa để đo thị sai theo camera thật. Đối chiếu 12 vùng với tranh. Sai khác màu không chứng minh độ chính xác hình học.
7. Đóng gói trình xem ngoại tuyến. Kiểm không yêu cầu mạng, đổi camera, xem khối, phóng gần, đặt lại, khôi phục WebGL và màn hình nhỏ. Xem ảnh thật trước khi báo kết quả. Ghi hạn chế còn thấy.
8. Lưu hướng dẫn chạy, thông số, hash, ảnh kiểm và kết quả tại thư mục evidence riêng của cảnh. Commit đúng tệp trong từng kho. Cập nhật HANDOFF.json, STATE.md, .continue-here.md và hàng đợi duyệt. Dừng ở mốc Long yêu cầu. Tạm duyệt và nghiệm thu cuối là hai trạng thái riêng.
