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
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$code/river/cycles.py" -- $work $width 24 0
& $blender -b --factory-startup --disable-autoexec "$work/$id.blend" --python-exit-code 1 -P "$code/river/check.py"
node "$code/river/sweep.mjs" $work $id
Copy-Item -LiteralPath "$work/$id.png" -Destination "studio-work/rebuild/$id.png"
& "$code/compare.ps1" -Folder studio-work/rebuild -Scenes ([int]$id.Substring(1))
Copy-Item -LiteralPath "studio-work/rebuild/detail/$id.png" -Destination "$work/Detail.png"
node "$code/vale/build.mjs" studio-work/review $work
node "$code/vale/proof.mjs" studio-work/review studio-work/browser
```

Tham số cuối của cycles.py luôn là 0 cho A01–A09. Chỉ có camera gốc. build.mjs nhận thêm các thư mục đã kiểm tra để đóng gói nhiều cảnh cùng lúc. Thứ tự chọn theo mã. Các PNG nằm cùng thư mục với tệp Blender của từng cảnh. Trước khi đóng gói, chạy compare.ps1 với các ảnh PNG đặt chung một thư mục. Chép bảng so 2× vào từng thư mục nguồn dưới tên Detail.png.

## A01 v72 · Kiểm tra hình khối và bề mặt

Mọi lệnh sau chạy ở thư mục chứa `portfolio` và `portfolio-planning`. Giữ bản v70 làm đối chứng. `kyanite.js` dựng sống đá cong, bờ phía tây và lối mòn chìm trong thảm cỏ. `windsong.js` dựng lá cuộn theo gân. Tọa độ UV dọc theo tinh thể nằm ở khoảng 64–65, trên bờ cỏ ở khoảng 72–73. Trình xem dùng chúng để xoay hướng vân, trình tạo LOD giữ tương phản màu ở lối mòn. `promontory.js` dựng khe đá, mỏm cỏ và đường phấn trên các mặt tam giác của `basin.js`. Cảnh này dùng `vault.js` cho tháp, `oak.js` cho các nhánh lớn, `ridges.js` cho đá dọc chân trời, `faults.js` cho vách và bọt ở chân thác. Thay vật thể, đèn, chất liệu hoặc camera đều cần dựng lại lượt đối chứng trước khi tính màu theo ảnh gen. Hệ số dùng cho v72 là 1.57. Dùng 18 mẫu ở cả hai lượt 1920 × 476. Mật độ mây và độ phản xạ ngói cùng băng được lưu trong dữ liệu GLB. WebGL lọc B-spline 4 × 4 khi phóng lớn, thử độ sâu trước khi trộn từng mẫu, giảm màu từ ảnh tham chiếu khi nhìn nghiêng. Nắng loang trên mái và gỗ theo hướng mặt trời tại mặt phẳng cao 45,5 m. Cycles và WebGL tạo hai mẫu nhiễu khác nhau. WebGL gom các đèn cục bộ không tạo bóng của A01 vào một vòng lặp để giảm mã shader biên dịch.

```powershell
node "$code/vale/relief.mjs" "$paint/A01.glb" "$out/shape"
node "$code/vale/survey.mjs" $out "$out/poses"
node "$code/vale/fibre.mjs" $out "$out/filter"
node "$code/vale/path-test.mjs" "$paint/A01.glb" "$out/A01" "$out/path.json"
node "$code/vale/kyanite-test.mjs" "$paint/A01.glb" "$out/beds.json" "$out/A01/data.js"
node "$code/vale/foundation-test.mjs" "$paint/A01.glb" "$out/foot.json" "$out/A01/data.js"
node "$code/vale/spring-test.mjs" "$paint/A01.glb" "$out/springs.json" "$out/A01/data.js"
node "$code/vale/still-test.mjs" $out "$out/ssaa"
node "$code/vale/strokes.mjs" $grid $old3840 $new3840 "$out/strokes.json"
node "$code/vale/strokes.mjs" $grid $oldWeb "$out/test/web.png" "$out/web-strokes.json" --web
```

- Sau khi dựng gói theo các bước bên dưới, chạy lại các lệnh với đường dẫn tương ứng. Hai ảnh Cycles phải là PNG RGB 3840 × 952, cùng góc máy. Đặt Cycles 24 mẫu, 100% độ phân giải trên tệp đã đóng gói. Không lưu đè tệp gốc.
- `relief.mjs` đo mặt đầu tiên trên các tam giác GLB, bỏ mây. Màu lam chỉ nước sông. Mức xám tính từ độ dốc chiều sâu. 184 lát cắt đọc tay ở hệ 1920 × 476 so phần giao và hợp theo vật liệu trong cửa sổ độ sâu. Khe vòm đo độ sâu xuyên qua. Đường mòn đo mặt đá phấn, không đếm màu vẽ trên đất. Chỉ kết luận về các lát đã chọn. `find-probe.mjs` nhận GLB và các cặp x,y để truy tìm các vật cản.
- `path-test.mjs` xét ba hàng dọc hai rãnh và sống đường trên GLB gốc. Đo lại mặt đường, mặt đất tại các tọa độ đó trên cả bốn tổ hợp LOD. Đường có 10 đỉnh mỗi mặt cắt. Khi rút gọn cần giữ cột 3, 5, 7 và hai biên. Các đỉnh đất ngay dưới được khóa trong từng vùng trước khi rút gọn.
- `still-test.mjs` chụp lần vẽ đầu và lần ghép bốn mẫu ở từng tư thế cố định tại buồm, tháp, thác, đá uốn, đường phía tây, làng và bể nước. Kiểm tra camera, bộ đệm, số yêu cầu bổ sung và vùng đang dùng. Đếm cực trị sáng tối có độ chênh trên 8 so với cả bốn điểm kề. Kết quả gồm cả đốm sáng hợp lệ. Đọc cùng ảnh và độ lệch chuẩn.
- `kyanite-test.mjs` xác minh hai mức lưới vùng tây, gồm hướng cạnh, diện tích, thể tích có dấu và độ cao so với mặt nước. Kiểm hướng các cạnh sau khi giảm lưới. Khi nhiều hơn hai mặt dùng chung cạnh, trình tạo giữ các đỉnh lân cận và thử lại. Đo cao độ đá cuội so với mực nước ở dải bờ tây. Tính độ chênh cao và màu tại 905 điểm trên năm đường cắt ngang. Phép đo không kiểm tra mọi giao cắt giữa các khối.
- `survey.mjs` đặt máy tại 19 vị trí tĩnh, kèm các ảnh khối và kiểm số vùng giữ lại. Các vị trí tĩnh bỏ qua chuyển động để so cùng tọa độ. Thử di chuyển thật bằng `stream-test.mjs`, `sweep.mjs` và `causeway.mjs`.
- `fibre.mjs` chạy cùng thao tác phóng buồm trên hai trang ngoại tuyến. Trang đối chứng tắt riêng nhánh B-spline khi biên dịch shader. Bắt buộc trùng vị trí, hướng máy, lưới, số tam giác và các vùng đã tải trước khi so độ nhảy sáng và độ tương phản.
- `strokes.mjs` so 26 vùng ở ba khoảng cách điểm ảnh. Hàm tương quan tính cả hướng tăng và giảm sáng. Đo thêm từng ô bằng cạnh Sobel trên độ sáng sRGB, ngưỡng 22, lọc cực đại, ghép một lần trong bán kính 4 px ở ảnh 3840, lệch hướng tối đa 30°. Điểm F1 phạt cả nét thiếu lẫn nét thừa. Cờ `--web` dùng ảnh RGB 1440 × 357 cùng góc chụp với `stream-test.mjs`, bán kính 2 px, bước 1, 2 và 5 px. Hai chế độ lấy trung bình diện tích khi thu nhỏ ảnh gen. Bóng đổ cũng có thể tạo cạnh. Không dùng chỉ số thay cho xem khối.

### Ô 11 · Bờ đá, làng và bể nước

`shelves.js` đặt nhà theo cao độ nền, chiều dài mái, độ dốc ngang và dọc, góc xoay riêng. Giữ nền ngang, thay tường hồi theo mép mái. Mỗi nhà dùng chung một lưới cho hai mặt và bảy hàng ngói so le mỗi bên. `travertine.js` tạo chân cầu, bệ nhà, 7 lòng bể và 9 cửa tràn. Trục Y thẳng đứng, đơn vị mét. Độ sâu hải đăng dựa trên giao tuyến của chân đá với mặt biển. Hình học phía sau, độ cao các bậc và tốc độ nước ra là ước lượng.

`Glacier` dùng khoảng U từ 80 đến 81 cho lớp nước nông và 88 đến 89 cho dải nước tràn. Khoảng U từ 84 đến 85 trên `Rock` dành cho vân dọc thành bể và vách đá. Giữ hai đầu dải nước khi rút gọn. Hình lưới mô tả một thời điểm. Quỹ đạo tính theo gia tốc trọng trường 9,81 m/s². Mặt nước biển danh nghĩa tại y = 0.

`foundation-test.mjs` lấy 25 lát thẳng đứng dưới phần lõi của mỗi bệ. Đo phần giao theo chiều cao với vách bên dưới trên bốn tổ hợp lưới. Dữ liệu bệ và vách được xuất ở tọa độ thế giới. Chưa kiểm tra độ chịu tải và phần chìa ra ngoài vùng đã đo.

`spring-test.mjs` kiểm cạnh, diện tích và dấu thể tích của 7 thành bể, 7 khối nước, 53 dải tràn và 1 mỏm cỏ. Mỗi cửa lấy 9 mẫu quỹ đạo. Bài kiểm riêng đo đỉnh thực của mỗi dải với mặt nước ở hai đầu trên 4 tổ hợp LOD. Kiểm tra này chưa bao quát mọi va chạm dọc tia nước hoặc khả năng tự giao của từng khối.

`gorgeMist` trong `A01.js` thay quầng sáng của ba đèn sát bể. Cycles dùng 12 vùng tán xạ, cắt theo độ sâu mặt trước và biến đổi bán kính theo nhiễu tại điểm gần tia nhất. `spindrift.js` trên web gộp ba đỉnh sương thành một dải dọc vách. Chỉ lấy mẫu khi tia nhìn cắt thể tích trước vật chắn. Tối đa 20 mẫu dọc tia, dùng lại vân nhiễu 3D của mây. WebGL bỏ qua bước này ở lượt phản chiếu. Hai cách đều xấp xỉ hơi nước tĩnh. Cycles tăng độ nhám và giảm Specular IOR Level trên ngói lam vùng làng xuống 0,048 để giảm phản xạ trắng. Mái vòm lớn nằm ngoài vùng giảm bóng.

`mist-test.mjs` dùng thư mục chứa `tiles.json`, `Original` và `Enhanced`. Hai ảnh nguồn phải trùng mã băm đã lưu. Tính trung bình diện tích tại 5.625 điểm ở ô 11 trong khung 1440 × 357. Ghi riêng sai số RGB, độ đồng hướng và biên độ thay đổi sáng tối, phần giao chia hợp của vùng sáng trên 207. Không suy độ khớp cả ô từ mẫu này.

```powershell
$tiles = 'Worlds-3D/A01-Spindrift'
node "$code/vale/mist-test.mjs" $tiles $oldWeb $old3840 "$out/test/web.png" $new3840 "$out/mist.json"
```

## A01 · Tải vùng nhìn thấy

Mở `Worlds-3D/A01-Spindrift-Review/index.html`. Trang này chạy độc lập trên máy, hỗ trợ cả file và HTTP. Ảnh đối chiếu ở `Worlds-3D/A01-Spindrift/index.html`. GLB và Blender giữ lưới gốc LOD0 để kiểm. Gói web lấy cảnh nền từ data.js, tải từng tệp trong chunks theo camera. Trình đọc GLB bên ngoài chỉ có vật liệu cơ sở. Các cảnh khác giữ quy trình trước.

Tạo một bản đối chứng và một bản phủ vân. Dùng bước kiểm Blender, sweep và tạo Detail.png ở trên cho bản phủ vân trước khi chạy build. Thư mục cha của portfolio chứa cả portfolio-planning và studio-work.

~~~powershell
$code = 'portfolio/tools/atelier'
$base = 'studio-work/control/A01'
$paint = 'studio-work/paint/A01'
$out = 'studio-work/spindrift'
$grid = 'portfolio-planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/evidence/a01-grid'
node "$code/river/pack.mjs" $base A01
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$code/river/cycles.py" -- $base 1920 18 0
node "$code/river/pack.mjs" $paint A01 --pigment "$base/A01.png" $grid 1.57
node "$code/vale/pages.mjs" $paint $base $grid
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P "$code/river/cycles.py" -- $paint 1920 18 0
& $blender -b --factory-startup --disable-autoexec "$paint/A01.blend" --python-exit-code 1 -P "$code/river/check.py"
node "$code/river/sweep.mjs" $paint A01
node "$code/vale/causeway.mjs" "$paint/A01.glb" studio-work/paint/stairs.json
Copy-Item "$paint/A01.png" studio-work/paint/A01.png
& "./$code/compare.ps1" -Folder studio-work/paint -Scenes 1
Copy-Item studio-work/paint/detail/A01.png "$paint/Detail.png"
node "$code/vale/build.mjs" $out --stream $paint
node "$code/vale/audit.mjs" $out "$out/audit.json"
node "$code/vale/proof.mjs" $out "$out/browser" A01
node "$code/vale/verify.mjs" $out "$out/browser" "$out/verified.json" --A01-only
node "$code/vale/stream-test.mjs" $out "$out/test"
node "$code/vale/stream-recovery.mjs" $out "$out/test/recovery.json"
~~~

- `districts.mjs` giữ biên địa hình bằng LockBorder. LOD1 dùng lại các đỉnh gốc với pháp tuyến, màu và UV. Khóa chung một số lưới nhỏ ở độ chi tiết gốc. Dùng ô 32 m cho phần chính, ô lớn hơn cho nền xa và cụm lặp lại.
- `stream.js` kiểm vùng nhìn và khoảng cách tới hộp bao. Ngưỡng tải 35 m, giữ tới 46 m. Khi lùi máy ra toàn cảnh, ngưỡng theo bán kính quỹ đạo là 140 m và 160 m. Giới hạn 6 vùng, 1,1 triệu tam giác bổ sung và 2 tệp tải đồng thời. Bỏ kết quả cũ khi máy chuyển hướng. Khôi phục lưới nền trước khi giải phóng lưới nét cao. Mô hình va chạm nền luôn hoạt động, bổ sung lưới gần khi tải xong.
- `pages.mjs` chiếu lại 12 ảnh đã lưu lên lưới ở 7680 × 1904. WebGL giữ màu nền trong 1024², thêm tối đa 3 lớp 1280 × 952. Mỗi mẫu phải qua kiểm tra độ sâu trước khi nội suy. Vùng nét cao dùng các điểm kiểm tra trong không gian 3D để chọn theo hướng nhìn và độ phóng đại. Chuyển sang vùng nét cao khi độ sâu hiện tại dưới 74% độ sâu gốc, giữ tới 87%. Khi cuộn vào, ưu tiên tối đa một ô dưới con trỏ tới 91,5% nếu có ba mẫu trong vùng nhắm. Vẫn dùng tối đa ba lớp. Đổi góc bằng kéo chuột, lùi xa hoặc đặt lại sẽ bỏ ưu tiên. Lớp không dùng được xóa để tái sử dụng bộ nhớ.
- `stream-test.mjs` kiểm đúng vùng vân dưới con trỏ khi phóng thác, tháp và buồm, giới hạn tải, chuyển máy nhanh, hoàn trả lưới nền. `stream-recovery.mjs` mô phỏng HTTP bằng tệp trên máy, cố tình làm thiếu một vùng và sai dữ liệu vùng khác để kiểm tra dự phòng. Kiểm toàn bộ tệp bằng `verify.mjs` ở bước đóng gói.

## Bản duyệt riêng A01 trước khi chia vùng

Mở `Worlds-3D/A01-Review/index.html` từ thư mục cha. Chọn **Khối** để kiểm hình, kéo để xoay, lăn chuột để tiến hoặc lùi. Chọn **Góc gốc** để đặt lại camera. Ảnh so 2× dùng cùng vùng cắt. Ảnh gốc bên trái, Cycles bên phải.

Để dựng lại, dùng công thức một cảnh ở trên với `$id = 'A01'` và 64 mẫu. Giữ kích thước 1920 × 476. Chạy các lệnh dưới đây sau bước proof trong cùng thư mục làm việc.

```powershell
node "$code/vale/audit.mjs" studio-work/review studio-work/review/audit.json
node "$code/vale/verify.mjs" studio-work/review studio-work/browser studio-work/report.json --A01-only
& "./$code/vale/reference.ps1" -Folder studio-work/review -Web studio-work/browser -Out studio-work/zones.json -Scenes A01
```

- `windsong.js` dựng tàu, cột buồm, dây, thêu và cờ. `basin.js` đặt địa hình, bờ và lối đi. `citadel.js` đặt sân, vòm, tháp, tầng đá và mây. `A01.js` bố trí toàn cảnh và đèn. `lighting.mjs` đặt phơi sáng, hệ số ánh sáng, sương và bloom.
- Cycles dùng AgX Medium High Contrast, Fog Glow, màu và sương theo độ sâu, tối đa hai lần tán xạ trong mây. Hai bộ dựng xấp xỉ quầng tán xạ quanh các đèn đã chọn bằng phân bố Gaussian, giới hạn theo độ sâu tia nhìn. Đổi vị trí đèn trong mã rồi dựng lại để tâm quầng di chuyển theo. Riêng hơi nước ở bể A01 dùng vị trí theo vách đá. WebGL lấy mẫu trường mật độ 3D đến bề mặt gần nhất, kể cả khi phản chiếu từ nước. GLB chứa hình học và thông số. Xem ánh sáng và hậu kỳ trong trình xem đi kèm hoặc render tệp Blender bằng F12.
- Cảnh tĩnh. Hình dạng vải và lá thể hiện một thời điểm có gió. Quỹ đạo nước dùng gia tốc 9,81 m/s² và tiết diện thu hẹp theo tốc độ. Chuyển động camera được kiểm bằng 13 đường thử gồm ba hướng tới cột buồm, sân và trụ cầu. Các đường thử chỉ xác nhận khoảng hở dọc quãng đã đi.
- Kết quả `--A01-only` chỉ có hiệu lực cho gói một cảnh. Bỏ cờ này để kiểm đủ chín cảnh.

## Vật liệu và ánh sáng

Bản chín cảnh cũ dùng 26 mẫu cho A01, A02, A03, 24 mẫu cho A04, A09 và 22 mẫu cho bốn cảnh còn lại. `lighting.mjs` đặt nguồn sáng, sương, quầng sáng và phơi sáng riêng cho mỗi cảnh. Thông số nằm trong GLB. Độ nhám ở giữa dải và tỉ lệ kim loại dùng trường PBR tiêu chuẩn. Biên độ biến thiên và độ phản xạ điện môi nằm trong extras của vật liệu. Trình đọc GLB khác có thể bỏ qua các thông số mở rộng, đèn và hậu kỳ.

`cycles.py` tạo nút vật liệu khi đọc GLB. `surfaces.js` tạo vân theo tọa độ thế giới cho WebGL, lọc bớt chi tiết nhỏ hơn điểm ảnh khi camera lùi xa. Ở A04, Cycles dùng từng khối mây kín làm biên tán xạ. Hệ số tán xạ trong từng khối cố định để tránh tính lại nhiễu cho từng bước dọc tia. WebGL dùng `cumulus.js` tạo trường mật độ 3D theo vị trí, góc xoay và kích thước các khối. Tia nhìn dừng tại độ sâu vật thể. Tia phản xạ từ biển dùng cùng trường mật độ. Chế độ Khối trả lại lưới gốc. Bờ mây và bóng giữa hai bộ dựng có thể khác nhau. Mây A07 giữ vật liệu bề mặt cho một phần ánh sáng đi qua. Ở A09, hai đèn diện tích mô phỏng ánh sáng dội lên cây ven vịnh. WebGL xấp xỉ bằng hai nguồn sáng có bán kính hữu hạn. Hình học, màu gốc, ảnh nhúng và vị trí máy dùng chung cho cả hai bản xem.

## Kiểm tra

- check.py mở lại tệp Blender, so chỉ số mặt, mẫu vị trí, dữ liệu ảnh đã đóng gói, camera, tỉ lệ và cấu hình Cycles.
- sweep.mjs tính quãng di chuyển được phép, sau đó so khoảng cách đoạn đã đi với các tam giác trong GLB. A07 có thêm đường nhắm thẳng vào thân khí cầu. Kết quả chỉ bao phủ các lần thử này.
- audit.mjs duyệt từng tam giác trong hệ tọa độ thế giới, kể cả bản sao đã biến đổi. Tỉ lệ được đánh dấu khi cạnh dài nhất chia chiều cao ngắn nhất lớn hơn 20. Cỏ, dây cáp và vảy có thể mảnh do chủ ý.
- proof.mjs mở file URL ngoại tuyến, chụp góc duy nhất của từng cảnh và kiểm tra tỉ lệ, vị trí máy, hướng nhìn, mã băm hình học và lỗi trình duyệt.
- Với đủ 9 thư mục, chạy `node "$code/vale/audit.mjs" studio-work/review studio-work/review/audit.json` rồi `node "$code/vale/verify.mjs" studio-work/review studio-work/browser studio-work/report.json`. Kiểm tra lại cả gói nén cho giao thức file, chữ ký nội dung, ảnh đối chiếu và kết quả thử va chạm.
- So hai lần kết xuất cùng góc bằng `node "$code/vale/meter.mjs" $oldScenes $newScenes $oldBrowser $newBrowser $outputJson`. Hai thư mục trình duyệt chứa tệp PNG và JSON của proof.mjs ở 1366 × 768. Chương trình kiểm tra dữ liệu hình học, ảnh nhúng, màu, thông số camera và lưới trước khi so độ sáng. Báo cáo ghi riêng vùng sáng, vùng tối và phân vị trên mã sRGB cho từng cảnh. Chỉ số không thay thế duyệt trực quan.
- Màu, bóng, sương và phản chiếu WebGL xấp xỉ Cycles. Chế độ Khối giữ nước và bầu trời. Khi phóng gần A01, sau 320 ms đứng yên và tải xong vùng, trình xem ghép bốn mẫu lệch dưới một điểm ảnh. Ảnh hiện tại giữ nguyên đến khi ghép xong. Di chuyển hủy lượt ghép. Góc gốc giải phóng bộ đệm RGBA8. Cụm 29 lá bay phía trước không chặn di chuyển trong gói web A01. Lưới GLB đầy đủ vẫn được kiểm cả cụm lá. Chưa đo tốc độ đường bay điện ảnh.
