import { GroupMeta, QuizQuestion } from '../types/quiz';
import { inf201OutlineGroups, inf201OutlinePart1 } from './inf201OutlinePart1';
import { inf201OutlinePart2 } from './inf201OutlinePart2';

export { inf201OutlineGroups };

export const inf201OutlineQuestions: QuizQuestion[] = [
  ...inf201OutlinePart1,
  ...inf201OutlinePart2,
];

const outlineById = new Map<number, QuizQuestion>(
  inf201OutlineQuestions.map((q) => [q.id, q])
);

// Exact blueprint from "GIỚI HẠN KIỂM TRA CUỐI KÌ I — Học phần: INF201"
// 40 questions (0.25 pt each = 10.0), 60 minutes.
export const inf201FinalGroups: GroupMeta[] = [
  { code: 'Bài 1', title: 'Chia sẻ tài nguyên mạng LAN & Lệnh chẩn đoán CMD', shortTitle: 'Mạng LAN & CMD', count: 6 },
  { code: 'Bài 2', title: 'Trình duyệt Web, Tìm kiếm nâng cao & Kiểm chứng CRAAP', shortTitle: 'Web & CRAAP', count: 8 },
  { code: 'Bài 3', title: 'Thư điện tử công vụ & Quản lý hộp thư thông minh', shortTitle: 'Email & Hộp thư', count: 6 },
  { code: 'Bài 4', title: 'An toàn không gian mạng, Mã độc & Bảo mật 2FA', shortTitle: 'An toàn & 2FA', count: 8 },
  { code: 'Bài 5', title: 'Vận hành Microsoft Defender & Cứu dữ liệu USB', shortTitle: 'Defender & USB', count: 4 },
  { code: 'Bài 6', title: 'Điện toán đám mây & Đồng bộ tự động PC-Cloud', shortTitle: 'Cloud & Sync', count: 8 },
];

function buildExamFromIds(sourceIds: number[]): QuizQuestion[] {
  return sourceIds.map((srcId, index) => {
    const q = outlineById.get(srcId);
    if (!q) {
      throw new Error(`Missing INF201 outline question id=${srcId}`);
    }
    return {
      ...q,
      id: index + 1,
    };
  });
}

// 4 completely non-overlapping 40-question exams (160 unique questions from the 240-question bank),
// each matching the matrix: Bài 1 (6), Bài 2 (8), Bài 3 (6), Bài 4 (8), Bài 5 (4), Bài 6 (8).
export const inf201FinalQuestions1: QuizQuestion[] = buildExamFromIds([
  // Bài 1 (6)
  2, 5, 10, 15, 24, 19,
  // Bài 2 (8)
  37, 38, 41, 44, 48, 52, 59, 51,
  // Bài 3 (6)
  86, 98, 104, 106, 107, 100,
  // Bài 4 (8)
  122, 126, 132, 137, 138, 146, 158, 143,
  // Bài 5 (4)
  177, 179, 170, 183,
  // Bài 6 (8)
  193, 197, 202, 240, 195, 196, 201, 208,
]);

export const inf201FinalQuestions2: QuizQuestion[] = buildExamFromIds([
  // Bài 1 (6)
  3, 6, 13, 18, 27, 30,
  // Bài 2 (8)
  39, 42, 47, 49, 56, 61, 63, 70,
  // Bài 3 (6)
  85, 91, 94, 101, 103, 87,
  // Bài 4 (8)
  121, 133, 139, 149, 140, 148, 157, 136,
  // Bài 5 (4)
  176, 180, 171, 186,
  // Bài 6 (8)
  198, 204, 216, 227, 194, 211, 213, 209,
]);

export const inf201FinalQuestions3: QuizQuestion[] = buildExamFromIds([
  // Bài 1 (6)
  4, 7, 17, 20, 29, 33,
  // Bài 2 (8)
  45, 50, 62, 66, 67, 73, 76, 65,
  // Bài 3 (6)
  90, 92, 95, 105, 109, 112,
  // Bài 4 (8)
  128, 129, 130, 151, 131, 141, 145, 165,
  // Bài 5 (4)
  188, 189, 175, 181,
  // Bài 6 (8)
  215, 217, 225, 228, 212, 222, 223, 210,
]);

export const inf201FinalQuestions4: QuizQuestion[] = buildExamFromIds([
  // Bài 1 (6)
  9, 14, 16, 22, 32, 35,
  // Bài 2 (8)
  54, 55, 60, 64, 69, 74, 79, 84,
  // Bài 3 (6)
  93, 96, 102, 108, 115, 119,
  // Bài 4 (8)
  135, 155, 163, 167, 144, 152, 160, 162,
  // Bài 5 (4)
  191, 192, 173, 190,
  // Bài 6 (8)
  218, 221, 230, 235, 226, 229, 232, 220,
]);
