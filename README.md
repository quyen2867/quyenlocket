# Locket Quyen07 — Vercel Portal

Cổng cấu hình **Locket Quyen07** triển khai trực tiếp trên **Vercel**, kết nối tới API gốc qua Vercel Proxy (`/api/portal/:path*`) và tự động gắn nhãn thương hiệu **Quyen07** cho tệp `.mobileconfig`.

## Cấu trúc dự án

```text
├── index.html          # Giao diện chính (Warm Cream Gold & Midnight Locket Gold)
├── vercel.json         # Cấu hình Rewrite Proxy tới máy chủ gốc
├── api/
│   └── mobileconfig.js # Serverless Function tải & đổi PayloadDisplayName/PayloadOrganization sang Quyen07
└── README.md           # Hướng dẫn triển khai
```

## Tính năng chính

- **2 chế độ giao diện:** Tông kem vàng ấm (Sáng) và **Midnight Locket Gold** (Đêm).
- **Hero & Radar Singapore:** Mockup iPhone + mã QR, đo độ trễ DoH Singapore trực tiếp, 4 thẻ thống kê.
- **Tạo hồ sơ @Locket thật:**
  - Kiểm tra tài khoản qua `POST /api/portal/locket-check`.
  - Tạo hồ sơ DNS qua `POST /api/portal/profiles` (nhận `profile.id` và mã `AT-...`).
  - Thẻ **Gold Pass 3D** tương tác nghiêng theo chuột & xuất ảnh PNG.
  - Tra cứu hồ sơ bằng mã riêng.
- **Tải `.mobileconfig` qua `api/mobileconfig.js`:** Tải tệp từ máy chủ gốc theo `profile.id`, đổi `PayloadDisplayName` và `PayloadOrganization` sang `Quyen07` và giữ nguyên hoàn toàn `ServerURL` cùng chứng chỉ Root CA.
- **Trình thử khung Widget 1080×1080:** 12 mẫu khung, 5 sticker, tải ảnh từ máy, chú thích tùy chỉnh và xuất PNG.
- **Bảng 3 gói DNS, Hướng dẫn A→Z & FAQ:** Đầy đủ lộ trình cài đặt và phác đồ xử lý lỗi.

## Hướng dẫn đưa lên Vercel

1. Giải nén tệp `locket-quyen07-vercel.zip`.
2. Đưa thư mục lên GitHub/GitLab hoặc chạy trực tiếp bằng Vercel CLI:
   ```bash
   npx vercel --prod
   ```
3. Không cần biến môi trường bổ sung; `vercel.json` đã cấu hình sẵn proxy `/api/portal/:path*` và `api/mobileconfig.js` tự động chạy dưới dạng Node.js Serverless Function.
