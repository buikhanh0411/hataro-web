export const formatVnd = (price: number): string =>
  `${price.toLocaleString('vi-VN')} ₫`;

export const formatDateTime = (value: string): string =>
  new Date(value).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

export const formatDate = (value: string): string =>
  new Date(value).toLocaleDateString('vi-VN');
