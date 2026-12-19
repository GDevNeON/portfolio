import type { LoadState } from '../loading/loadState'

export const states = {
  vi: {
    initial: 'Tải lần đầu', preparing: 'Chuẩn bị vẽ', slow: 'Tải chậm', hold: 'Chờ chặng',
    offline: 'Mất mạng', resuming: 'Kết nối lại', partial: 'Thiếu chi tiết', failed: 'Lỗi cảnh',
    again: 'Thử lại thất bại', storage: 'Không lưu được tùy chọn', hint: 'Tốc độ khung hình thấp',
    empty: 'Menu trống', one: 'Một đích', many: 'Nhiều đích', disabled: 'Đích chưa sẵn sàng',
    overflow: 'Danh sách dài', long: 'Tên dự án dài', missing: 'Thiếu ảnh', loading: 'Đang mở ảnh',
    error: 'Lỗi ảnh', review: 'Chờ bản dựng', media: 'Lỗi ảnh đối chiếu',
  },
  en: {
    initial: 'First visit', preparing: 'Preparing', slow: 'Slow transfer', hold: 'Waiting for the next section',
    offline: 'Offline', resuming: 'Reconnected', partial: 'Missing detail', failed: 'Scene failure',
    again: 'Retry failed', storage: 'Settings could not be saved', hint: 'Sustained low frame rate',
    empty: 'Empty menu', one: 'One destination', many: 'Several destinations', disabled: 'Unavailable destination',
    overflow: 'Long list', long: 'Long project title', missing: 'Missing image', loading: 'Opening image',
    error: 'Image error', review: 'Pending render', media: 'Comparison image error',
  },
} as const

export type Sample = keyof typeof states.vi

export function transferSample(key: Sample): LoadState {
  const preparing = key === 'preparing'
  const percent = preparing ? 100 : key === 'slow' ? 48 : 12
  return {
    generation: 1, phase: preparing ? 'preparing' : 'transferring', step: preparing ? 'compile' : 'transfer',
    slow: key === 'slow' ? 'stalled' : null, basis: 'bytes', percent, loaded: percent, total: 100,
    totalItems: 1, completedItems: preparing ? 1 : 0, warningIds: [], assets: [],
  }
}
