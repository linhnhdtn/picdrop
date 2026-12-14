# PicDrop

Web app (PWA) để upload, xem và tải ảnh nội bộ. Plan: `Plan dự án PicDrop – Web upload & tải ảnh (PWA).md`.

Stack: Next.js 16 + TypeScript + Tailwind, PostgreSQL 16 + Prisma 7, MinIO (S3 API, image `pgsty/minio`), sharp, Nginx.
MVP **không có đăng nhập**: chỉ mở trong mạng nội bộ/VPN khi lên server.

## Chạy local

```bash
cp .env.example .env          # sửa mật khẩu
npm install                   # tự chạy `prisma generate`
```

**Chạy đủ stack giống production** → http://localhost:8080

```bash
docker compose up -d --build
npm run db:seed               # (tuỳ chọn) 30 ảnh mẫu
```

**Dev (hot reload)** → http://localhost:3000 (cổng bận thì `npx next dev -p 3100`)

```bash
docker compose up -d db minio minio-init
npm run db:migrate
npm run dev
```

Service worker chỉ chạy ở bản production (cổng 8080). MinIO console: http://localhost:9001.

## Scripts

| Lệnh                                          | Việc                                                     |
| --------------------------------------------- | -------------------------------------------------------- |
| `npm run lint` / `typecheck` / `format:check` | Kiểm tra code                                            |
| `npm test` / `npm run test:coverage`          | Unit test `src/lib` (coverage dòng ≥ 70%)                |
| `npm run test:e2e`                            | Playwright, chạy vào stack đang chạy (`E2E_BASE_URL`)    |
| `npm run db:migrate` / `db:seed`              | Migration (dev) / seed ảnh mẫu                           |
| `npm run purge`                               | Xoá hẳn ảnh đã xoá mềm quá `PURGE_AFTER_DAYS` (mặc định 7) |
| `npm run backup` / `restore`                  | Backup / restore DB + bucket                             |

## API

| Method | Endpoint                         | Ghi chú                                                   |
| ------ | -------------------------------- | --------------------------------------------------------- |
| POST   | `/api/uploads`                   | multipart `files` (≤20 file, ≤10 MB), kết quả theo từng file |
| GET    | `/api/images?q=&cursor=`         | 24 ảnh/trang, tìm không dấu                               |
| GET    | `/api/images/:id/thumb`          | WEBP 480px, cache immutable                               |
| GET    | `/api/images/:id/download`       | ảnh gốc, tên file UTF-8 (`?inline=1` cho share sheet)     |
| POST   | `/api/images/zip`                | `{ ids: [] }` hoặc `{ all: true }`, ≤200 ảnh / 1 GB, stream |
| DELETE | `/api/images/:id`                | xoá mềm                                                   |
| GET    | `/api/health` · `/api/version`   | healthcheck · build đang chạy                             |

## Vận hành

- **Backup hằng ngày** (cron): `30 2 * * * cd /opt/picdrop && bash scripts/backup.sh >> backups/backup.log 2>&1`
  → `backups/db/*.dump` (giữ 14 bản, `KEEP=`) + `backups/objects/` (mirror bucket). Copy thư mục `backups/` sang ổ/máy khác.
- **Diễn tập restore mỗi tháng**: `bash scripts/restore.sh backups/db/<file>.dump picdrop_restore_test`, so số dòng, rồi `docker compose exec db dropdb -U picdrop picdrop_restore_test`.
- **Restore thật**: `docker compose stop app` → `bash scripts/restore.sh backups/db/<file>.dump` → `docker compose start app`.
- **Dọn ảnh đã xoá** (cron hằng ngày): `docker compose run --rm migrate npm run purge` hoặc `npm run purge` trên host.
- **Cập nhật app**: `docker compose up -d --build app`. Người đang mở app thấy toast "Có bản mới – Tải lại".
- **Kill switch service worker** (khi bản lỗi bị cache trên máy người dùng): `SW_KILL=1 docker compose up -d --build app` → worker tự gỡ và xoá cache; sửa lỗi xong build lại bình thường.
- **Giám sát**: `GET /api/health` (db + s3), cảnh báo khi ổ đĩa > 80%.
- Chuyển MinIO → AWS S3: để trống `S3_ENDPOINT`, không sửa code.
