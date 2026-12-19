# Nền chạy NeON · Phase 1

Mở PowerShell trong kho `portfolio`. Kho kế bên phải là `portfolio-planning`, chứa nguồn ở `sketches/resources` và biên bản trong [thư mục phase](../../../portfolio-planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/). Tệp cục bộ ở `../Worlds-3D` cần được chuyển riêng nếu đổi máy. Không đưa bản vẽ và ảnh chụp kiểm thử vào bản phát hành.

Đã dùng Node 24.18.0, Vite 7.2.7, TypeScript 5.9.3, React 19.2.3, Three 0.184.0, Vitest 4.1.5, Playwright 1.60.0 và Blender 5.3.1. Giữ phiên bản theo package-lock. Chỉ chạy `npm ci` trong checkout sạch thiếu dependency. Bản thử dùng Edge hoặc Chrome cục bộ. Biến CHROME_PATH nhận đường dẫn trình duyệt nếu không ở vị trí chuẩn.

## Ba cách xem

- Chạy `node tools/atelier/serve.mjs ../Worlds-3D 4189` rồi mở [A01](http://127.0.0.1:4189/?scene=A01). Nhấp đúp để chọn tâm trên vật thể, kéo để xoay, cuộn để tiến gần, chuột phải để tịnh tiến, phím 0 để về chính diện. Bật Xem khối để kiểm tra hình học không màu. Tắt Xem khối để so trước và sau Hậu kỳ. Nút Bản Cycles mở ảnh đã hậu kỳ của camera đặt sẵn gần nhất. Thao tác tự do không tự sinh ảnh Cycles mới.
- Chạy `npm run dev:foundation`. Mở [đối chiếu](http://127.0.0.1:4175/foundation.html?scene=A01#art-review), [mẫu vật liệu](http://127.0.0.1:4175/foundation.html) hoặc [mẫu khối](http://127.0.0.1:4175/foundation.html?sample=tracer). Bộ chữ và trạng thái nằm trong mục so chữ và khung đọc. Các ví dụ mô phỏng độc lập với lượt tải thật.
- Mở tệp .blend trong Blender. Camera mặc định là góc đối chiếu. Chọn Inspection | side hoặc rear trong Outliner rồi Ctrl + Num0. Num0 thoát camera. Xem Rendered hoặc F12 để đánh giá vật liệu. Chế độ Solid dùng màu đỉnh. Có thể chọn tách đối tượng, đổi vật liệu và di chuyển tự do. F12 tạo Render Result, lưu ra tệp mới nếu cần.

Không mở máy chủ thứ hai trên cùng cổng. Ctrl+C đóng máy chủ đã mở trong terminal. Trước khi kiểm tự động, đóng riêng máy chủ preview 4175 và 4176 do mình mở. Cổng 4189 độc lập.

## Kiểm tra từ kho ứng dụng

```powershell
node scripts/foundation-manifest.mjs --check
node scripts/foundation-assets.mjs --check
npm run test:foundation -- --testTimeout=90000 --hookTimeout=90000 --no-cache
node node_modules/vitest/vitest.mjs run tests/pages tests/contexts tests/utils --pool=threads --maxWorkers=1
node node_modules/eslint/bin/eslint.js src/foundation tests/foundation scripts/foundation-*.mjs tools/atelier/*.js tools/atelier/*.mjs
npm run build
npm run build:foundation
npm run verify:foundation -- --suite all
node tools/atelier/orbit-proof.mjs ../studio-work/orbitproof A01 A02 A03 A04 A05 A06 A07 A08 A09
```

Dòng cuối cần máy chủ 4189 đang chạy. Harness foundation tự mở máy chủ riêng, kiểm mã nhận dạng đầu cuối và ghi receipt.json. Có thể tách `--case review-gallery` hoặc `--case state-catalog`. Không sửa mã hoặc thay ảnh giữa lượt đo. Khi thử lại sau lỗi phải giữ biên bản cũ. Xem thêm [asset](ASSETS.md) và [nội dung](CONTENT.md).

Đo trong bản build foundation theo [quy trình hiệu năng](../../../portfolio-planning/phases/01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d/01-PERFORMANCE.md). Lệnh kiểm điều kiện là `npm run measure:foundation -- --guard`. Lượt mẫu dùng `npm run measure:foundation -- --scenario lab-active --quality full --material authored-pbr --sample 1`. Cần đủ số 1, 2, 3 cho mỗi tổ hợp full/low và authored-pbr/authored-transmission trước khi tổng hợp. Thiết bị cùng môi trường phải khớp. Không thay kết quả thiết bị đích bằng số đo giả lập.

`npm run dev` vẫn chạy portfolio cũ ở / và /contact. Không gửi form trong kiểm thử. Entry thông thường tách khỏi foundation và loại thư mục review. Bản build thử riêng không phải bản để công bố. Chia commit theo mốc với đường dẫn tường minh trong từng kho. Kiểm bằng `git status --short --untracked-files=no` và `git -C ../portfolio-planning status --short --untracked-files=no`.
