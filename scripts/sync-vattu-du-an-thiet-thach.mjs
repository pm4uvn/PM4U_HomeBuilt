// Đồng bộ vật tư dự án DA_HMS_001 theo danh mục tham khảo Thiết Thạch.
// - Giữ nguyên các dòng vat_tu_du_an không có giá Thiết Thạch (nguồn Cát Nghi-only cũ) để không mất task/lịch sử.
// - Cập nhật các dòng đã có sang NCC_THIET_THACH + don_gia_du_kien = don_gia_thiet_thach.
// - Thêm các vật tư có giá Thiết Thạch nhưng chưa có trong dự án, khối lượng để trống để không làm lệch ngân sách.
//
// Cách dùng:
//   node scripts/sync-vattu-du-an-thiet-thach.mjs --thu   -> chạy thử rồi ROLLBACK
//   node scripts/sync-vattu-du-an-thiet-thach.mjs         -> cập nhật thật
import "dotenv/config";
import pg from "pg";

const chayThu = process.argv.includes("--thu");
const MA_DU_AN = "DA_HMS_001";
const MA_NCC_THIET_THACH = "NCC_THIET_THACH";

const TASKS = [
  ["CHOT_MAU", "Chốt mẫu", 1],
  ["DUYET_GIA", "Duyệt giá", 2],
  ["DAT_HANG", "Đặt hàng", 3],
  ["GIAO_HANG", "Giao hàng", 4],
  ["KIEM_TRA", "Kiểm tra vật tư", 5],
  ["THI_CONG", "Thi công", 6],
  ["NGHIEM_THU", "Nghiệm thu", 7],
];

const client = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  ssl: { rejectUnauthorized: false },
});

function plannedTotal(qty, price) {
  return qty == null || price == null ? null : Number(qty) * Number(price);
}

await client.connect();

try {
  await client.query("BEGIN");

  const { rows: [duAn] } = await client.query("SELECT id FROM du_an WHERE ma_du_an = $1", [MA_DU_AN]);
  if (!duAn) throw new Error(`Không tìm thấy dự án ${MA_DU_AN}`);

  const { rows: [ncc] } = await client.query(
    `INSERT INTO nha_cung_cap (ma_nha_cung_cap, ten_nha_cung_cap, loai_nha_cung_cap)
     VALUES ($1, 'Thiết Thạch', 'Nhà thầu')
     ON CONFLICT (ma_nha_cung_cap) DO UPDATE SET ten_nha_cung_cap = EXCLUDED.ten_nha_cung_cap
     RETURNING id`,
    [MA_NCC_THIET_THACH],
  );

  const { rows: legacyCatNghiOnly } = await client.query(`
    SELECT vt.ma_vat_tu, vt.ten_vat_tu
    FROM vat_tu_du_an vtda
    JOIN vat_tu vt ON vt.id = vtda.id_vat_tu
    WHERE vtda.id_du_an = $1
      AND vt.don_gia_thiet_thach IS NULL
    ORDER BY vt.ma_vat_tu
  `, [duAn.id]);

  const { rows: existing } = await client.query(`
    SELECT vtda.id, vtda.id_vat_tu, vtda.khoi_luong_du_kien, vt.don_gia_thiet_thach
    FROM vat_tu_du_an vtda
    JOIN vat_tu vt ON vt.id = vtda.id_vat_tu
    WHERE vtda.id_du_an = $1
      AND vt.don_gia_thiet_thach IS NOT NULL
  `, [duAn.id]);

  let updated = 0;
  for (const row of existing) {
    const price = Number(row.don_gia_thiet_thach);
    await client.query(
      `UPDATE vat_tu_du_an
       SET id_nha_cung_cap = $1,
           don_gia_du_kien = $2,
           thanh_tien_du_kien = $3,
           ngay_cap_nhat = now()
       WHERE id = $4`,
      [ncc.id, price, plannedTotal(row.khoi_luong_du_kien, price), row.id],
    );
    updated++;
  }

  const { rows: missing } = await client.query(`
    SELECT vt.id, vt.ma_vat_tu, vt.ten_vat_tu, vt.don_vi_tinh, vt.don_gia_thiet_thach, n.ten_nhom_vat_tu
    FROM vat_tu vt
    JOIN nhom_vat_tu n ON n.id = vt.id_nhom_vat_tu
    WHERE vt.don_gia_thiet_thach IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM vat_tu_du_an vtda
        WHERE vtda.id_du_an = $1 AND vtda.id_vat_tu = vt.id
      )
    ORDER BY vt.ma_vat_tu
  `, [duAn.id]);

  let inserted = 0;
  for (const vt of missing) {
    const { rows: [insertedRow] } = await client.query(
      `INSERT INTO vat_tu_du_an (
         id_du_an, id_vat_tu, id_nha_cung_cap, khu_vuc_su_dung,
         khoi_luong_du_kien, khoi_luong_thuc_te, don_vi_tinh,
         don_gia_du_kien, don_gia_chot, thanh_tien_du_kien, thanh_tien_chot,
         nguoi_mua, trang_thai_chot_mau, trang_thai_dat_hang, trang_thai_giao_hang, trang_thai_thi_cong,
         ghi_chu
       ) VALUES ($1,$2,$3,$4,NULL,NULL,$5,$6,NULL,NULL,NULL,'chua_xac_dinh','chua_chot','chua_dat','chua_giao','chua_thi_cong',$7)
       RETURNING id`,
      [
        duAn.id,
        vt.id,
        ncc.id,
        vt.ten_nhom_vat_tu,
        vt.don_vi_tinh,
        Number(vt.don_gia_thiet_thach),
        "Thêm theo danh mục tham khảo Thiết Thạch 22/07/2026; khối lượng cần CĐT rà soát.",
      ],
    );

    for (const [maCongViec, tenCongViec, thuTu] of TASKS) {
      await client.query(
        `INSERT INTO cong_viec_vat_tu (id_vat_tu_du_an, ma_cong_viec, ten_cong_viec, thu_tu, trang_thai)
         VALUES ($1,$2,$3,$4,'chua_lam')`,
        [insertedRow.id, maCongViec, tenCongViec, thuTu],
      );
    }
    inserted++;
  }

  const summary = await client.query(`
    SELECT
      count(*)::int AS total_project_items,
      count(*) FILTER (WHERE vt.don_gia_thiet_thach IS NOT NULL)::int AS thiet_thach_items,
      count(*) FILTER (WHERE ncc.ma_nha_cung_cap = $2)::int AS supplier_thiet_thach,
      count(*) FILTER (WHERE vt.don_gia_thiet_thach IS NULL)::int AS legacy_cat_nghi_only,
      coalesce(sum(vtda.thanh_tien_du_kien), 0)::numeric AS tong_du_kien
    FROM vat_tu_du_an vtda
    JOIN vat_tu vt ON vt.id = vtda.id_vat_tu
    LEFT JOIN nha_cung_cap ncc ON ncc.id = vtda.id_nha_cung_cap
    WHERE vtda.id_du_an = $1
  `, [duAn.id, MA_NCC_THIET_THACH]);

  console.log(`Giữ lại Cát Nghi-only (không xóa): ${legacyCatNghiOnly.length}`);
  console.log(`Cập nhật sang Thiết Thạch: ${updated}`);
  console.log(`Thêm mới theo Thiết Thạch: ${inserted}`);
  console.log("Tổng hợp sau đồng bộ:", summary.rows[0]);
  if (legacyCatNghiOnly.length > 0) {
    console.log("Mẫu legacy Cát Nghi-only giữ lại:", legacyCatNghiOnly.slice(0, 8).map((r) => `${r.ma_vat_tu} - ${r.ten_vat_tu}`));
  }
  if (missing.length > 0) {
    console.log("Mẫu vật tư thêm mới:", missing.slice(0, 12).map((r) => `${r.ma_vat_tu} - ${r.ten_vat_tu}`));
  }

  if (chayThu) {
    await client.query("ROLLBACK");
    console.log("✅ Chạy thử thành công — đã ROLLBACK, DB không thay đổi.");
  } else {
    await client.query("COMMIT");
    console.log("✅ Đã đồng bộ vật tư dự án theo danh mục Thiết Thạch.");
  }
} catch (e) {
  await client.query("ROLLBACK");
  console.error("❌ Lỗi — đã ROLLBACK:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
