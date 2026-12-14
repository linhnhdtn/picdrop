# Plan dự án PicDrop – Web upload & tải ảnh (PWA)

Dec 14, 2026 · @Lbeo

## Tóm tắt dự án

PicDrop là web app upload, xem và tải ảnh, chạy được như app trên iOS và Android nhờ PWA. Dự án cần **1 fullstack dev trong 9 ngày làm việc** (\~65 giờ, gồm 1 ngày dự phòng), không phải lên App Store hay Google Play.

| Hạng mục | Nội dung |
| --- | --- |
| Mục tiêu | Người dùng upload nhiều ảnh, xem thư viện, tải về từng ảnh hoặc cả gói, trên web và trên điện thoại như app |
| Nhân sự | 1 Fullstack dev (Next.js/Node), 0.5 QA ở 2 ngày cuối |
| Thời gian | 9 ngày làm việc: 8 ngày phát triển + 1 ngày dự phòng |
| Stack | Next.js + TypeScript + Tailwind, PostgreSQL, MinIO/S3, sharp, PWA (Serwist) |
| Hạ tầng | Docker Compose trên Ubuntu, Nginx, HTTPS (Let's Encrypt) |
| Design | Canvas UI đã có: màn Desktop và Mobile ([xem design](https://claude.ai/artifact/6oL5psntK4xCwgJUsQ2zta)) |

**Quyết định kỹ thuật chính**

- **PWA thay vì app native.** Code một lần, cài từ trình duyệt. Sandbox của trình duyệt giới hạn quyền truy cập điện thoại, nên an toàn hơn app native. Nếu sau này cần lên store thì bọc bằng Capacitor.
- **Upload đi qua API.** File ≤10 MB nên server validate magic bytes, xoá EXIF và tạo thumbnail trước khi lưu.
- **Bucket private.** Mọi lượt tải đều đi qua API và stream về với `Content-Disposition: attachment`.
- **MinIO khi dev/on-prem, S3 khi lên production.** Chỉ đổi biến môi trường, không sửa code.

## Tiến độ (14/12/2026)

| Ngày | Ticket | Trạng thái |
| --- | --- | --- |
| D1 | PD-1 → PD-4 | Xong |
| D2 | PD-5 → PD-7 | Xong (file giả → 415, >10 MB → 413, lô lỗi 1 file vẫn lưu 4 file, EXIF/GPS bị xoá) |
| D3 | PD-8, PD-9 | Xong (Tab + Enter mở hộp chọn file, 3 upload song song, huỷ thì không lưu) |
| D4 | PD-10 → PD-13 | Xong (tìm không dấu, thumb immutable, lưới 4 → 2 cột, xoá mềm + xác nhận; thêm xoá nhiều ảnh cho mobile) |
| D5 | PD-14 → PD-16 | Xong (zip 200 ảnh: RAM đỉnh ~95 MB) |
| D6 | PD-21 → PD-24 | Xong. Service worker tự viết (`public/sw.js`) thay Serwist vì Next 16 build bằng Turbopack |
| D7 | PD-17, PD-18 | Xong (CSP nonce, unit test + 7 e2e Playwright, CI GitHub Actions). Chấm điểm securityheaders.com cần domain |
| D8 | PD-20 | Xong (backup + restore drill). **PD-19 (deploy + SSL) chờ server và tên miền** |

Chưa kiểm thử trên iPhone/Android thật (chờ HTTPS với domain): test case 6, 7, 8.

## Phạm vi tính năng

MVP gồm 11 tính năng, chưa có đăng nhập. Đăng nhập và album để sang Phase 2.

| # | Tính năng | Ưu tiên | Ghi chú |
| --- | --- | --- | --- |
| 1 | Upload nhiều ảnh (kéo thả, chọn file, chụp ảnh trên mobile), có thanh tiến trình | Must | Tối đa 20 ảnh/lần |
| 2 | Kiểm tra file: JPG, PNG, WEBP, GIF, tối đa 10 MB/ảnh | Must | Không nhận SVG |
| 3 | Thư viện dạng lưới: thumbnail, tên, dung lượng, ngày | Must | Phân trang 24 ảnh |
| 4 | Tải từng ảnh về, giữ chất lượng gốc | Must | iOS: lưu vào Photos qua share sheet |
| 5 | Cài app lên màn hình chính (PWA) trên iOS và Android | Must | Có hướng dẫn cài riêng cho iOS |
| 6 | Mở app toàn màn hình, xem được thumbnail đã cache khi mất mạng | Must | Service worker |
| 7 | Tải nhiều ảnh: file .zip trên desktop, share sheet trên mobile | Should | Tối đa 200 ảnh/lần |
| 8 | Copy link ảnh | Should |  |
| 9 | Xoá ảnh (có xác nhận) | Should | Xoá mềm |
| 10 | Tìm ảnh theo tên file, không phân biệt dấu | Should |  |
| 11 | Thông báo khi có bản cập nhật app mới | Should | Nút "Tải lại" |

**Phase 2 (ngoài phạm vi):** đăng nhập (NextAuth), album, link chia sẻ có hạn dùng, chuyển HEIC sang JPG, CDN cho thumbnail, bọc Capacitor để lên store, push notification.

## Kiến trúc và tech stack

Toàn bộ backend chạy trong một Docker Compose trên server Ubuntu. Next.js vừa phục vụ giao diện vừa làm API, nên chỉ có một codebase TypeScript.

&#91;embedded content: Kiến trúc PicDrop · 5 thành phần\]

Điện thoại chỉ nói chuyện với Nginx qua HTTPS. Next.js là nơi duy nhất đọc và ghi PostgreSQL và bucket ảnh.

| Lớp | Công nghệ | Lý do chọn |
| --- | --- | --- |
| Frontend | Next.js (App Router), React, TypeScript, TailwindCSS | Stack mặc định của team, SSR tốt cho SEO và Core Web Vitals |
| PWA | `app/manifest.ts`, Serwist (service worker) | Có sẵn trong Next.js, cấu hình cache rõ ràng |
| Backend | Next.js Route Handlers (Node runtime) | Không cần service riêng cho app nhỏ |
| Xử lý ảnh | `sharp`, `file-type` | Nhanh, xoá được EXIF, tạo thumbnail WEBP |
| Database | PostgreSQL 16 + Prisma | Migration có kiểm soát, dễ mở rộng ở Phase 2 |
| Lưu ảnh | MinIO (dev/on-prem), AWS S3 (production) | Cùng một API S3, không bị khoá vào nhà cung cấp |
| Hạ tầng | Docker Compose, Nginx, Let's Encrypt, GitHub Actions | Đơn giản, chạy được trên 1 VPS |

## Thiết kế PWA

App cài được trên cả hai nền tảng. Android cài bằng 1 chạm qua nút "Cài app". iOS phải cài thủ công qua Safari (Share → Add to Home Screen), nên app hiện màn hướng dẫn riêng cho iOS.

**Thành phần**

| Thành phần | Triển khai | Ghi chú |
| --- | --- | --- |
| Web App Manifest | `app/manifest.ts` (có sẵn trong Next.js): `name`, `short_name`, `display: standalone`, `theme_color`, `start_url: /` | Icon 192, 512 và maskable 512 |
| Icon iOS | `apple-touch-icon` 180×180, splash theo màu nền | iOS không đọc icon từ manifest một cách ổn định |
| Service worker | Serwist: precache app shell, cache thumbnail (CacheFirst, 7 ngày, tối đa 300 ảnh), API danh sách (NetworkFirst) | Không cache ảnh gốc và route download |
| Trang offline | `/offline`: báo mất mạng, vẫn xem được thumbnail đã cache | Upload bị tắt khi offline |
| Cập nhật app | Service worker có phiên bản, hiện toast "Có bản mới – Tải lại" | Kèm cơ chế kill switch để đẩy bản sạch khi có sự cố |
| HTTPS | Bắt buộc ở staging và production | Service worker chỉ chạy trên HTTPS |

**Hành vi theo nền tảng**

| Tình huống | Android | iOS |
| --- | --- | --- |
| Cài app | Nút "Cài app" dùng sự kiện `beforeinstallprompt` | Màn hướng dẫn 3 bước, chỉ hiện trong Safari và khi chưa cài |
| Upload | `<input type="file" accept="image/*" multiple>`: chọn từ Thư viện, Camera hoặc Files | Giống Android |
| Tải 1 ảnh | Tải thường, ảnh vào thư mục Download/Gallery | `navigator.share({ files })` → "Lưu hình ảnh" vào Photos |
| Tải nhiều ảnh | Share sheet, hoặc file .zip | Share sheet (tối đa 10 ảnh/lần); file .zip sẽ vào app Files |
| Ảnh HEIC | Hiếm gặp | Phase 2: chuyển sang JPG ở server |

Trình duyệt không hỗ trợ Web Share API sẽ tự chuyển về cách tải thường.

## API, data model và hạ tầng

App có 6 endpoint, 1 bảng dữ liệu, chạy 4 container.

**API**

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| POST | `/api/uploads` | Multipart, tối đa 20 file. Trả kết quả theo từng file (`ok` / `error`) |
| GET | `/api/images?q=&cursor=` | Danh sách, phân trang cursor 24 ảnh, tìm theo tên |
| GET | `/api/images/:id/thumb` | Thumbnail WEBP, `Cache-Control: max-age=31536000, immutable` |
| GET | `/api/images/:id/download` | Stream ảnh gốc, `Content-Disposition: attachment; filename*=UTF-8''...` |
| POST | `/api/images/zip` | Body `{ ids: [] }`, stream file .zip (tối đa 200 ảnh hoặc 1 GB) |
| DELETE | `/api/images/:id` | Xoá mềm; job định kỳ dọn object trên S3 |

**Data model (Prisma)**

```prisma
model Image {
  id           String    @id @default(uuid()) @db.Uuid
  originalName String    @db.VarChar(255)
  storageKey   String    @unique @db.VarChar(255)  // original/<uuid>.<ext>
  thumbKey     String    @db.VarChar(255)          // thumbs/<uuid>.webp
  mimeType     String    @db.VarChar(50)
  sizeBytes    BigInt
  width        Int?
  height       Int?
  checksum     String    @db.VarChar(64)           // sha256
  createdAt    DateTime  @default(now())
  deletedAt    DateTime?
  @@index([createdAt(sort: Desc)])
}
```

**Cấu trúc thư mục**

```
picdrop/
├─ docker-compose.yml · Dockerfile · nginx/default.conf · .env.example
├─ prisma/schema.prisma
├─ public/icons/            # 192, 512, maskable, apple-touch-icon
└─ src/
   ├─ app/
   │  ├─ manifest.ts         # PWA manifest
   │  ├─ sw.ts               # service worker (Serwist)
   │  ├─ offline/page.tsx
   │  ├─ page.tsx            # upload + thư viện
   │  └─ api/                # uploads, images, images/[id]/{download,thumb}, images/zip
   ├─ components/            # Dropzone, UploadQueue, ImageGrid, ImageCard, InstallPrompt, UpdateToast
   └─ lib/                   # s3, db, image (sharp + file-type), share, validators, rateLimit
```

**Thư viện:** `prisma`, `@aws-sdk/client-s3`, `sharp`, `file-type`, `archiver`, `zod`, `@tanstack/react-query`, `react-dropzone`, `@serwist/next`.

**Hạ tầng**

| Container | Image | Vai trò |
| --- | --- | --- |
| app | Build từ Dockerfile (Node LTS) | Next.js: UI + API |
| db | `postgres:16` | Metadata ảnh |
| minio | `minio/minio` | Lưu ảnh gốc và thumbnail (bucket private) |
| nginx | `nginx:stable` | HTTPS, `client_max_body_size 200m`, rate limit 10 request/phút cho upload, tắt buffer cho zip |

Biến môi trường chính: `DATABASE_URL`, `S3_ENDPOINT` (để trống khi dùng AWS S3), `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `MAX_FILE_MB=10`, `MAX_FILES_PER_REQUEST=20`.

## Bảo mật

Trọng tâm bảo mật là server và ảnh người dùng đã upload. Trên điện thoại, PWA chạy trong sandbox của trình duyệt: không đọc được Photos, danh bạ hay file của app khác, chỉ nhận đúng những ảnh người dùng tự chọn.

| Biện pháp | Chống lại | Ticket |
| --- | --- | --- |
| Kiểm tra magic bytes (`file-type`), whitelist 4 định dạng, không nhận SVG | File độc giả ảnh, XSS qua SVG | PD-5 |
| Đổi tên file thành UUID khi lưu | Path traversal, ghi đè file | PD-5 |
| Giới hạn dung lượng ở Nginx và API, rate limit cho upload | Spam, làm đầy ổ đĩa | PD-5, PD-17 |
| Xoá EXIF bằng `sharp().rotate()` | Lộ vị trí GPS trong ảnh | PD-6 |
| Bucket private, tải ảnh qua API | Bị liệt kê và tải toàn bộ ảnh | PD-4, PD-14 |
| CSP chặt (`script-src 'self'`), `X-Content-Type-Options: nosniff`, không dùng script từ CDN lạ | JS độc bị chèn vào app | PD-17 |
| HTTPS + HSTS | Nghe lén, giả mạo trên đường truyền | PD-19 |
| Chỉ xin quyền khi thật cần (không xin vị trí, danh bạ, thông báo) | Bị hack cũng không có quyền để lạm dụng | – |
| Service worker có phiên bản và kill switch | Gỡ code độc khỏi máy người dùng sau sự cố | PD-22 |
| `npm audit`, Dependabot, log và cảnh báo bất thường | Bị tấn công qua thư viện bên thứ ba | PD-18, PD-20 |

**Đã chốt (14/12/2026): MVP không có đăng nhập** (bỏ cả Basic Auth lẫn form login cho đơn giản). Local chỉ mở cổng trên `127.0.0.1` nên an toàn. Khi lên server thật: chặn truy cập bằng firewall/VPN/mạng nội bộ, hoặc bật lại đăng nhập. Phase 2: đăng nhập (NextAuth).

## Backlog (Jira)

Backlog gồm 7 epic, 24 ticket, tổng khoảng 65 giờ. Cột Ngày khớp với timeline bên dưới.

| Key | Epic | Story | Est. (h) | Ngày | Acceptance criteria |
| --- | --- | --- | --- | --- | --- |
| PD-1 | E1 Setup | Khởi tạo Next.js + TS + Tailwind + ESLint/Prettier | 2 | D1 | `npm run dev` chạy, lint pass |
| PD-2 | E1 Setup | Docker Compose (app, db, minio, nginx), tự tạo bucket private | 3 | D1 | `docker compose up` chạy đủ 4 container |
| PD-3 | E1 Setup | Prisma schema + migration + seed | 2 | D1 | Bảng `Image` được tạo, có dữ liệu mẫu |
| PD-4 | E1 Setup | Module `lib/s3.ts` (put, get, delete, stream) | 2 | D1 | Chạy được với cả MinIO và S3 |
| PD-5 | E2 Upload API | `POST /api/uploads`: validate magic bytes, dung lượng, số lượng | 4 | D2 | File .exe đổi đuôi .jpg trả 415; file >10 MB trả 413 |
| PD-6 | E2 Upload API | Xử lý `sharp`: xoá EXIF, xoay ảnh, thumbnail WEBP 480px | 3 | D2 | Ảnh tải về không còn GPS; thumbnail ≤60 KB |
| PD-7 | E2 Upload API | Rollback khi lỗi, trả kết quả theo từng file | 2 | D2 | Lô 5 file có 1 file lỗi: 4 file vẫn được lưu |
| PD-8 | E3 Upload UI | Dropzone: kéo thả, chọn file, đi được bằng bàn phím | 3 | D3 | Đúng design; Tab + Enter mở được hộp chọn file |
| PD-9 | E3 Upload UI | Hàng đợi upload: tiến trình, huỷ, thử lại, 3 file song song | 4 | D3 | Huỷ giữa chừng thì ảnh đó không được lưu |
| PD-10 | E4 Thư viện | `GET /api/images`: phân trang cursor, tìm theo tên | 2 | D4 | 24 ảnh/trang; tìm không phân biệt dấu |
| PD-11 | E4 Thư viện | `GET /thumb` với cache header immutable | 1 | D4 | Lần tải thứ 2 lấy từ cache |
| PD-12 | E4 Thư viện | ImageGrid + ImageCard, trạng thái rỗng/loading/lỗi, lazy load | 4 | D4 | Lưới 4 cột → 2 cột trên mobile; LCP <2.5s |
| PD-13 | E4 Thư viện | Xoá ảnh (xoá mềm) + hộp xác nhận + toast | 2 | D4 | Xoá xong ảnh biến mất khỏi lưới |
| PD-14 | E5 Download | Tải từng ảnh (stream, tên file UTF-8) | 2 | D5 | Tên có dấu đúng trên Chrome, Safari, Edge |
| PD-15 | E5 Download | Chế độ chọn nhiều + `POST /zip` | 4 | D5 | Zip 200 ảnh, RAM container <300 MB |
| PD-16 | E5 Download | Copy link ảnh | 1 | D5 | Copy vào clipboard, hiện toast |
| PD-21 | E6 PWA | Manifest + bộ icon (192, 512, maskable, apple-touch-icon 180) | 2 | D6 | Lighthouse báo "Installable" |
| PD-22 | E6 PWA | Service worker (Serwist): cache app shell + thumbnail, trang offline, toast cập nhật, kill switch | 3 | D6 | Mất mạng vẫn mở app và xem thumbnail đã cache |
| PD-23 | E6 PWA | Nút "Cài app" cho Android, màn hướng dẫn cài cho iOS | 2 | D6 | Đúng nút theo nền tảng; ẩn khi đã cài |
| PD-24 | E6 PWA | Tải về trên mobile qua `navigator.share({ files })`, có fallback | 3 | D6 | Trên iPhone, ảnh được lưu vào Photos |
| PD-17 | E7 Release | Rate limit, security headers (CSP, HSTS, nosniff) | 3 | D7 | Điểm A trên securityheaders.com |
| PD-18 | E7 Release | Test: unit (validators, image) + e2e Playwright (upload → tải về, cài PWA) | 6 | D7 | CI pass; coverage phần `lib/` ≥70% |
| PD-19 | E7 Release | Deploy staging → production, SSL Let's Encrypt | 3 | D8 | Có HTTPS, smoke test pass |
| PD-20 | E7 Release | Backup (`pg_dump` hằng ngày + `mc mirror` bucket), README vận hành | 2 | D8 | Restore thử thành công trên staging |

Mã ticket đánh theo thứ tự tạo, nên trong bảng epic E6 PWA (PD-21 đến PD-24) đứng trước E7 Release (PD-17 đến PD-20).

## Timeline và các mốc

Dự án go-live cuối ngày thứ 8 và có 3 mốc duyệt. Mỗi mốc là một lần duyệt với bên yêu cầu trước khi làm tiếp.

&#91;embedded content: Timeline 9 ngày · 3 mốc\]

Từ D6 trở đi, staging phải có HTTPS để test PWA trên điện thoại thật. Nếu trễ quá 1 ngày, PD-16 (copy link) và phần zip của PD-15 sẽ lùi sang sau go-live.

## Kiểm thử, deploy và vận hành

Sản phẩm chỉ go-live khi cả 10 case dưới đây pass trên thiết bị thật: 1 iPhone (Safari) và 1 Android (Chrome).

**Test case chính**

| # | Case | Kỳ vọng |
| --- | --- | --- |
| 1 | Upload 20 ảnh cùng lúc | Tất cả được lưu, tiến trình hiển thị đúng |
| 2 | File giả (.php đổi đuôi .jpg), file SVG, file 11 MB | Bị từ chối, có thông báo lỗi rõ ràng |
| 3 | Tên file `ảnh tết #1 (final).jpg` | Lưu và tải về đúng tên |
| 4 | Ảnh chụp dọc từ iPhone | Thumbnail hiển thị đúng chiều |
| 5 | Zip 200 ảnh | RAM container ổn định dưới 300 MB |
| 6 | Cài PWA trên Android bằng nút "Cài app" | App mở toàn màn hình, đúng icon và tên |
| 7 | Cài PWA trên iPhone theo màn hướng dẫn | App mở toàn màn hình, đúng icon và tên |
| 8 | Tải 1 ảnh trong PWA trên iPhone | Share sheet mở, "Lưu hình ảnh" vào Photos |
| 9 | Bật chế độ máy bay rồi mở app | Hiện trang offline và thumbnail đã cache |
| 10 | Deploy bản mới khi app đang mở | Hiện toast "Có bản mới", bấm Tải lại thì lên bản mới |

**Môi trường và deploy**

1. **Dev:** Docker Compose trên máy dev, MinIO local.
2. **Staging:** tạm thời chạy local (chưa có domain), **test trên trình duyệt desktop trước** (`localhost` được coi là HTTPS nên PWA/service worker chạy được; giả lập mobile bằng DevTools). Test điện thoại thật (`mkcert` hoặc tunnel) để sau, khi có domain.
3. **Production:** server riêng của khách, Docker Compose + Nginx + Let's Encrypt, **MinIO trên server** (đã chốt). Let's Encrypt làm khi có domain.
4. **CI (GitHub Actions):** lint, unit test, build image; deploy staging khi merge `main`, deploy production bằng tag.

**Vận hành**

- Backup: `pg_dump` hằng ngày giữ 14 bản, `mc mirror` bucket sang ổ hoặc bucket khác; mỗi tháng restore thử 1 lần.
- Giám sát: healthcheck `/api/health`, cảnh báo khi ổ dùng trên 80%, log lỗi upload.
- Cập nhật: chạy `npm audit` hằng tuần, Dependabot tự mở PR; mỗi lần đổi cache phải tăng version service worker.

## Rủi ro và Definition of Done

Rủi ro lớn nhất là app không có đăng nhập, và các giới hạn PWA trên iOS.

| Rủi ro | Ảnh hưởng | Cách xử lý |
| --- | --- | --- |
| Không có đăng nhập: ai cũng upload và xem được | Cao | Rate limit, giới hạn tổng dung lượng; khi lên server chỉ mở trong mạng nội bộ/VPN, đăng nhập ở Phase 2 |
| Cài PWA trên iOS phải làm thủ công, nhiều bước | Trung bình | Màn hướng dẫn có hình minh hoạ, chỉ hiện trong Safari |
| Tải ảnh trên iOS vào app Files thay vì Photos | Trung bình | Dùng Web Share API (PD-24) |
| Ảnh HEIC từ iPhone | Thấp | Phase 2: chuyển sang JPG (cần `sharp` build có libheif) |
| `sharp` tốn CPU khi upload nhiều | Trung bình | Giới hạn chạy song song (p-limit), sau này tách ra worker/queue |
| Ổ MinIO đầy | Trung bình | Cảnh báo khi dùng trên 80%, chuyển sang S3 |
| Service worker cache bản cũ, người dùng kẹt ở phiên bản lỗi | Trung bình | Version + toast cập nhật + kill switch (PD-22) |

**Definition of Done (cho mỗi ticket)**

- [ ] Code được review, lint và type check pass
- [ ] Acceptance criteria của ticket pass, có test cho logic trong `lib/`
- [ ] Đúng design trên cả desktop và mobile 390px, nút bấm ≥44px
- [ ] Chạy được trên staging (HTTPS), đã thử trên iPhone và Android nếu ticket liên quan mobile
- [ ] README hoặc `.env.example` được cập nhật nếu có thay đổi cấu hình

**Quyết định đã chốt (14/12/2026)**

- Ảnh là nội dung **nội bộ**, nhưng MVP **không có đăng nhập** (cho đơn giản). Giới hạn truy cập bằng mạng khi lên server.
- Production: **server riêng, MinIO** (không dùng AWS S3).
- Image MinIO: dùng fork cộng đồng `pgsty/minio` + `pgsty/mc` (MinIO ngừng phát hành image chính thức). Code dùng S3 API nên đổi được bất cứ lúc nào.
- Tên miền: mua sau; **làm và chạy local trước**, D8 deploy production dời đến khi có domain.

**Câu hỏi còn mở**

- Ngày bắt đầu dự án và ngày go-live mong muốn?
- Tên miền và tên app chính thức (hiện dùng tạm là PicDrop)?
