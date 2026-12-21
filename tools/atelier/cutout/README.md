# A01 · Thung lũng hoàng kim

Bản duyệt cục bộ cho Phase 1, ART-03. Mở `Worlds-3D/A01-Cutout/index.html` bằng Edge. Giữ nguyên các tệp cùng thư mục. Không cần chạy máy chủ hoặc cài thư viện mới để xem.

- Kéo cảnh ở 1× để dịch máy, hoặc chọn **Xem chuyển động**. Mũi tên cũng dịch máy. **Góc gốc** hoặc phím **0** dừng máy và trả về toàn cảnh.
- Cuộn, chụm ngón hoặc dùng +/− để thu phóng. Kéo khi phóng để xem vùng khác. Ở màn dọc, chọn vị trí trên toàn cảnh nhỏ phía trên. Có 12 vùng theo thứ tự sáu cột, hai hàng.
- **Đối chiếu** giữ cùng vùng phóng. Kéo vạch để đổi tỉ lệ ảnh gốc bên trái và cảnh bên phải. Chọn **Ảnh gốc** để xem toàn bộ JPG. Khi mất WebGL 2 ngay từ đầu, trình xem dùng các lớp Canvas 2D với độ sâu trung bình.
- **A01.blend** mở ở cảnh `A01 | Cutout`. Máy đứng tại khung 1, 121, 241 và lệch cực đại tại khung 61, 181. Cảnh `Atelier | 35 groups` giữ bản dựng trước khi phục hồi. Vật liệu, ảnh cắt và máy đều nằm trong tệp. Mở **A01.mp4** để xem một chu kỳ WebGL. Chỉ dùng PNG hoặc canvas ở kích thước gốc để so màu.

## Nguồn và giới hạn

`survey.py` đọc trực tiếp 35 nhóm đánh số của `Atelier-Phase01/A01.blend`, lấy tam giác qua ma trận của máy có sẵn. `compile.mjs` tính độ sâu gần nhất theo nhóm, làm mượt rồi giới hạn khoảng cách để các lớp không xuyên nhau. `contours.mjs` hiệu chỉnh biên, `mattes.mjs` giữ các khoảng trống như vòm đá và dây buồm. Cờ vắng trong bản Atelier, được giữ theo yêu cầu đối chiếu 1:1 hiện tại. Từng pixel màu gốc hiển thị trên đúng một lớp, phần bù khuất lấy từ lân cận cùng lớp. Không tráo ảnh khi máy ở giữa. Trình xem và Blender dùng chung lưới, khoảng dịch và các ảnh đã tách.

Ảnh gốc là `portfolio-planning/sketches/resources/young-qin-10re.jpg`. Các ô gốc nằm trong `Worlds-3D/A01-Grid/Original`. 12 PNG nâng chi tiết tại `evidence/a01-grid/Enhanced` chỉ dùng để so khớp hình. Ảnh gốc giới hạn độ nét khi phóng lớn. Bản duyệt giữ góc máy hẹp, không suy ra mặt sau của cảnh. Đây là gói ngoại tuyến cục bộ, tách khỏi website chính và bản phát hành.

## Dựng lại

Từ thư mục cha của hai kho. Dùng Blender 5.3.1, Node 24, các gói của ứng dụng và Edge. Cần dữ liệu cục bộ kể trên cùng `Worlds-3D/A01-Spindrift-Review/spectral.css` và giấy phép phông. Chọn thư mục xuất mới để giữ các bản đã duyệt.

```powershell
$blender = 'D:/LONG_WORKSPACE_PLS_DONT_TOUCH/LONG_APPS/Blender Foundation/Blender 5.3/blender.exe'
$code = 'portfolio/tools/atelier/cutout'
$work = 'studio-work/check-a01'
$out = 'Worlds-3D/A01-Cutout-Rebuild'
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$code/survey.py" -- $work
node "$code/compile.mjs" $work $out
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$code/assemble.py" -- $work $out
& $blender -b --factory-startup --disable-autoexec "$out/A01.blend" --python-exit-code 1 -P "$code/check.py" -- $work
node "$code/package.mjs" $out
node "$code/studies.mjs" $work
node "$code/audit.mjs" $out $work
node "$code/functional.mjs" $out $work
node "$code/screens.mjs" $out "$work/screens"
node "$code/motion.mjs" $out $work
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$code/encode.py" -- $out $work
node "$code/check-clip.mjs" $out $work
```

Dừng nếu lệnh trả về mã khác 0. Đọc kết quả kiểm trong `reopen.json`, `proof/audit.json` và `proof/functional.json` tại thư mục làm việc. Kết quả khớp điểm ảnh chỉ có ý nghĩa tại 1920 × 476, tỉ lệ điểm ảnh thiết bị 1 và góc trung tính. Không tự suy ra quyết định duyệt từ các phép thử.
