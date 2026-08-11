// Bổ sung vật tư "Vận chuyển rác" theo báo giá Thiết Thạch.
// Nhóm: Gạch ốp lát (N01), đơn vị xe, khối lượng dự án 5, đơn giá 450.000đ.
//
// Cách dùng:
//   node scripts/add-vattu-van-chuyen-rac.mjs --thu   -> chạy thử rồi ROLLBACK
//   node scripts/add-vattu-van-chuyen-rac.mjs         -> cập nhật thật
import "dotenv/config";
import pg from "pg";

const chayThu = process.argv.includes("--thu");
const MA_VAT_TU = "VT131";
const TEN_VAT_TU = "Vận chuyển rác";
const MA_NHOM = "N01";
const MA_DU_AN = "DA_HMS_001";
const MA_NCC = "NCC_THIET_THACH";
const DON_VI_TINH = "xe";
const KHOI_LUONG = 5;
const DON_GIA = 450_000;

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

await client.connect();

try {
  await client.query("BEGIN");

  const { rows: [nhom] } = await client.query(
    "SELECT id, ten_nhom_vat_tu FROM nhom_vat_tu WHERE ma_nhom_vat_tu = $1",
    [MA_NHOM],
  );
  if (!nhom) throw new Error(`Không tìm thấy nhóm vật tư ${MA_NHOM}`);

  const { rows: [duAn] } = await client.query("SELECT id FROM du_an WHERE ma_du_an = $1", [MA_DU_AN]);
  if (!duAn) throw new Error(`Không tìm thấy dự án ${MA_DU_AN}`);

  const { rows: [ncc] } = await client.query("SELECT id FROM nha_cung_cap WHERE ma_nha_cung_cap = $1", [MA_NCC]);
  if (!ncc) throw new Error(`Không tìm thấy nhà cung cấp ${MA_NCC}`);

  const { rows: [vatTu] } = await client.query(
    `INSERT INTO vat_tu (
       ma_vat_tu, ten_vat_tu, id_nhom_vat_tu, don_vi_tinh, quy_cach,
       don_gia_thiet_thach, don_gia_tham_khao, nguon_mua_mac_dinh,
       can_chot_mau, can_theo_doi_tien_do, ghi_chu, trang_thai
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,'chua_xac_dinh',TRUE,TRUE,$8,'dang_dung')
     ON CONFLICT (ma_vat_tu) DO UPDATE SET
       ten_vat_tu = EXCLUDED.ten_vat_tu,
       id_nhom_vat_tu = EXCLUDED.id_nhom_vat_tu,
       don_vi_tinh = EXCLUDED.don_vi_tinh,
       quy_cach = EXCLUDED.quy_cach,
       don_gia_thiet_thach = EXCLUDED.don_gia_thiet_thach,
       don_gia_tham_khao = EXCLUDED.don_gia_tham_khao,
       ghi_chu = EXCLUDED.ghi_chu,
       ngay_cap_nhat = now()
     RETURNING id, ma_vat_tu`,
    [
      MA_VAT_TU,
      TEN_VAT_TU,
      nhom.id,
      DON_VI_TINH,
      "TT: Vận chuyển rác theo xe; báo giá 450.000đ/xe, tạm tính 5 xe.",
      DON_GIA,
      DON_GIA,
      "Bổ sung theo báo giá Thiết Thạch: Vận chuyển rác 5 xe x 450.000đ = 2.250.000đ.",
    ],
  );

  const thanhTien = KHOI_LUONG * DON_GIA;
  const existing = await client.query(
    "SELECT id FROM vat_tu_du_an WHERE id_du_an = $1 AND id_vat_tu = $2",
    [duAn.id, vatTu.id],
  );

  let vtdaId;
  if (existing.rows[0]) {
    vtdaId = existing.rows[0].id;
    await client.query(
      `UPDATE vat_tu_du_an SET
         id_nha_cung_cap = $1,
         khu_vuc_su_dung = $2,
         khoi_luong_du_kien = $3,
         don_vi_tinh = $4,
         don_gia_du_kien = $5,
         thanh_tien_du_kien = $6,
         ghi_chu = $7,
         ngay_cap_nhat = now()
       WHERE id = $8`,
      [
        ncc.id,
        nhom.ten_nhom_vat_tu,
        KHOI_LUONG,
        DON_VI_TINH,
        DON_GIA,
        thanhTien,
        "Bổ sung theo báo giá Thiết Thạch; cần xác nhận thực tế số xe.",
        vtdaId,
      ],
    );
  } else {
    const { rows: [inserted] } = await client.query(
      `INSERT INTO vat_tu_du_an (
         id_du_an, id_vat_tu, id_nha_cung_cap, khu_vuc_su_dung,
         khoi_luong_du_kien, don_vi_tinh, don_gia_du_kien, thanh_tien_du_kien,
         nguoi_mua, trang_thai_chot_mau, trang_thai_dat_hang, trang_thai_giao_hang, trang_thai_thi_cong, ghi_chu
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'chua_xac_dinh','chua_chot','chua_dat','chua_giao','chua_thi_cong',$9)
       RETURNING id`,
      [
        duAn.id,
        vatTu.id,
        ncc.id,
        nhom.ten_nhom_vat_tu,
        KHOI_LUONG,
        DON_VI_TINH,
        DON_GIA,
        thanhTien,
        "Bổ sung theo báo giá Thiết Thạch; cần xác nhận thực tế số xe.",
      ],
    );
    vtdaId = inserted.id;
  }

  const { rows: existingTasks } = await client.query(
    "SELECT ma_cong_viec FROM cong_viec_vat_tu WHERE id_vat_tu_du_an = $1",
    [vtdaId],
  );
  const existingTaskCodes = new Set(existingTasks.map((r) => r.ma_cong_viec));
  for (const [maCongViec, tenCongViec, thuTu] of TASKS) {
    if (existingTaskCodes.has(maCongViec)) continue;
    await client.query(
      `INSERT INTO cong_viec_vat_tu (id_vat_tu_du_an, ma_cong_viec, ten_cong_viec, thu_tu, trang_thai)
       VALUES ($1,$2,$3,$4,'chua_lam')`,
      [vtdaId, maCongViec, tenCongViec, thuTu],
    );
  }

  const check = await client.query(
    `SELECT vt.ma_vat_tu, vt.ten_vat_tu, n.ten_nhom_vat_tu, vtda.khoi_luong_du_kien,
            vtda.don_vi_tinh, vtda.don_gia_du_kien, vtda.thanh_tien_du_kien
     FROM vat_tu_du_an vtda
     JOIN vat_tu vt ON vt.id = vtda.id_vat_tu
     JOIN nhom_vat_tu n ON n.id = vt.id_nhom_vat_tu
     WHERE vtda.id = $1`,
    [vtdaId],
  );
  console.table(check.rows);

  if (chayThu) {
    await client.query("ROLLBACK");
    console.log("✅ Chạy thử thành công — đã ROLLBACK, DB không thay đổi.");
  } else {
    await client.query("COMMIT");
    console.log("✅ Đã bổ sung vật tư Vận chuyển rác vào catalog và dự án.");
  }
} catch (e) {
  await client.query("ROLLBACK");
  console.error("❌ Lỗi — đã ROLLBACK:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
