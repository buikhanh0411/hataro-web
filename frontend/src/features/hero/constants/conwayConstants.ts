import { LOGO_GRID_SIZE } from '../../../data/logoMatrix';

export const GRID_SIZE = LOGO_GRID_SIZE; // 96 x 96 (9,216 pixel cells)
export const CELL_SIZE = 4; // 384px x 384px canvas internal resolution

export interface Particle {
  currentX: number;
  currentY: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

export interface RedirectTarget {
  name: string;
  url: string;
}

export interface ConwayBoxProps {
  redirectTarget: RedirectTarget | null;
  onCancelRedirect: () => void;
  theme: 'dark' | 'light';
}

export type DisplayMode = 'conway' | 'logo' | 'transitioning';

export interface ConwayColors {
  canvasBg: string;
  conwayCell: string;
  avatarCell: string;
  avatarDimCell: string;
  conwayRgb: [number, number, number];
  avatarRgb: [number, number, number];
}

// Các mô hình thực thể Conway huyền thoại có khả năng sinh sôi bùng nổ, phá vỡ vòng lặp vô tận
export const R_PENTOMINO = [
  [1, 0], [2, 0],
  [0, 1], [1, 1],
  [1, 2],
]; // Methuselah sống hơn 1.100 thế hệ không ngừng biến hình

export const ACORN = [
  [1, 0],
  [3, 1],
  [0, 2], [1, 2], [4, 2], [5, 2], [6, 2],
]; // Methuselah sống 5.206 thế hệ và bắn ra 13 phi thuyền Glider

export const GLIDER = [
  [1, 0],
  [2, 1],
  [0, 2], [1, 2], [2, 2],
]; // Phi thuyền lướt bay chéo màn hình

export const LWSS = [
  [0, 0], [3, 0],
  [4, 1],
  [0, 2], [4, 2],
  [1, 3], [2, 3], [3, 3], [4, 3],
]; // Phi thuyền không gian bay ngang tốc độ cao

export const spawnPattern = (
  grid: Uint8Array,
  pattern: number[][],
  startX: number,
  startY: number,
) => {
  for (let i = 0; i < pattern.length; i++) {
    const px = (startX + pattern[i][0] + GRID_SIZE) % GRID_SIZE;
    const py = (startY + pattern[i][1] + GRID_SIZE) % GRID_SIZE;
    grid[py * GRID_SIZE + px] = 1;
  }
};
