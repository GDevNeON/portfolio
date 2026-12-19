export const runtimeCopy = {
  vi: {
    paused: 'Đang tạm dừng.', reduced: 'Đang giảm chuyển động.',
    ready: 'Mẫu sẵn sàng', sectionRetry: 'Thử lại chặng chưa thành công',
    offline: ['Mất kết nối.', 'Bạn vẫn xem được phần đã tải.'],
    resuming: ['Đã kết nối lại.', 'Đang tải tiếp.'],
    resumed: ['Đã kết nối lại.', ''],
    partial: 'Một chi tiết chưa tải được.',
    menu: 'Góc nhìn được giữ khi mở menu.', reading: 'Đang giữ góc khi đọc.',
    hold: 'Đang giữ góc nhìn. Hãy chờ mẫu sẵn sàng.',
    failed: ['Cảnh gặp sự cố khi mở.', 'Thử tải lại cảnh hoặc đọc nội dung bên dưới.'],
    again: ['Lần thử này chưa mở được cảnh.', 'Bạn vẫn có thể đọc nội dung bên dưới.'],
    restoring: ['Đang mở lại cảnh.', 'Bạn vẫn có thể đọc nội dung bên dưới.'],
    retry: 'Thử lại cảnh',
  },
  en: {
    paused: 'Paused.', reduced: 'Reduced motion is on.',
    ready: 'Study ready', sectionRetry: 'Section retry unsuccessful',
    offline: ['You’re offline.', 'Loaded content is still available.'],
    resuming: ['Connection restored.', 'Loading resumed.'],
    resumed: ['Connection restored.', ''],
    partial: 'One detail couldn’t load.',
    menu: 'The view stays still while the menu is open.', reading: 'Holding your view while you read.',
    hold: 'Holding the current view. Wait until the study is ready.',
    failed: ['This scene couldn’t open.', 'Retry the scene or read the content below.'],
    again: ['The retry couldn’t open the scene.', 'You can still read the content below.'],
    restoring: ['Reopening the scene.', 'You can still read the content below.'],
    retry: 'Retry scene',
  },
} as const

export const hintCopy = {
  vi: {
    message: 'Cảnh đang chạy chậm; đổi mức chi tiết nếu muốn',
    settings: 'Xem mức chi tiết',
    dismiss: 'Bỏ qua gợi ý',
  },
  en: {
    message: 'The scene is running slowly. You can change the detail level.',
    settings: 'View detail settings',
    dismiss: 'Dismiss suggestion',
  },
}

export const loadingCopy = {
  vi: {
    hello: 'Khám phá thế giới của NeON.',
    loading: 'Đang tải thế giới',
    bytes: 'Theo số byte đã nhận.', items: 'Theo số mục đã tải.',
    preparing: 'Sắp sẵn sàng, vui lòng chờ thêm một chút',
    slow: 'Việc tải đang chậm hơn dự kiến.',
    queue: 'Đang xếp lượt tải', transfer: 'Đang nhận dữ liệu cảnh', verify: 'Đang kiểm tra tệp',
    decode: 'Đang giải mã mô hình', compile: 'Đang chuẩn bị vật liệu', draw: 'Đang vẽ khung hình đầu tiên',
  },
  en: {
    hello: 'Explore NeON’s world.',
    loading: 'Loading the world',
    bytes: 'Based on bytes received.', items: 'Based on items loaded.',
    preparing: 'Almost ready. Please wait a little longer.',
    slow: 'Loading is taking longer than expected.',
    queue: 'Waiting for the transfer', transfer: 'Receiving scene data', verify: 'Checking the file',
    decode: 'Decoding the model', compile: 'Preparing materials', draw: 'Drawing the first frame',
  },
} as const
