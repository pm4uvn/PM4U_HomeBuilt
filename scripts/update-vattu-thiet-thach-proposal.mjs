// Cập nhật don_gia_thiet_thach trong vat_tu theo proposal Thiết Thạch 22/07/2026.
// Nguồn: v_danh_sach_vat_tu_cap_nhat_gia_Thiết_Thạch_22072026.xlsx, sheet SQL_IMPORT.
//
// Cách dùng:
//   node scripts/update-vattu-thiet-thach-proposal.mjs --thu   -> chạy thử rồi ROLLBACK
//   node scripts/update-vattu-thiet-thach-proposal.mjs         -> cập nhật thật
import "dotenv/config";
import { readdirSync } from "node:fs";
import XLSX from "xlsx";
import pg from "pg";

const FILE_PREFIX = "v_danh_sach_vat_tu_cap_nhat_gia_";
const SHEET = "SQL_IMPORT";
const chayThu = process.argv.includes("--thu");

const file = readdirSync(".").find((name) => name.startsWith(FILE_PREFIX) && name.endsWith(".xlsx"));
if (!file) {
  throw new Error(`Không tìm thấy file Excel bắt đầu bằng ${FILE_PREFIX}`);
}

const wb = XLSX.readFile(file, { cellDates: true });
const sheet = wb.Sheets[SHEET];
if (!sheet) {
  throw new Error(`Không tìm thấy sheet ${SHEET} trong ${file}`);
}

// 2 dòng đầu là tiêu đề; header thật ở dòng 3 (index 2).
const rows = XLSX.utils.sheet_to_json(sheet, { range: 2, defval: null, raw: true });

function num(v) {
  if (v === null || v === "") return null;
  if (typeof v === "number") return v;
  const cleaned = String(v).replace(/[₫,\s]/g, "");
  return cleaned === "" ? null : Number(cleaned);
}

const client = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  ssl: { rejectUnauthorized: false },
});

await client.connect();

try {
  await client.query("BEGIN");

  const dbRows = (await client.query("SELECT id, ma_vat_tu, ten_vat_tu, don_gia_thiet_thach FROM vat_tu")).rows;
  const dbMap = new Map(dbRows.map((r) => [r.ma_vat_tu, r]));

  const unmatched = rows.filter((r) => !dbMap.has(r.ma_vat_tu));
  if (unmatched.length > 0) {
    throw new Error(`Không tìm thấy ${unmatched.length} mã vật tư trong DB: ${unmatched.map((r) => r.ma_vat_tu).join(", ")}`);
  }

  let updated = 0;
  let unchanged = 0;
  let cleared = 0;
  let filled = 0;
  const changedSamples = [];

  for (const r of rows) {
    const db = dbMap.get(r.ma_vat_tu);
    const oldGia = db.don_gia_thiet_thach == null ? null : Number(db.don_gia_thiet_thach);
    const newGia = num(r.don_gia_thiet_thach);

    if (oldGia === newGia) {
      unchanged++;
      continue;
    }

    await client.query("UPDATE vat_tu SET don_gia_thiet_thach = $1, ngay_cap_nhat = now() WHERE id = $2", [newGia, db.id]);
    updated++;
    if (oldGia == null && newGia != null) filled++;
    if (oldGia != null && newGia == null) cleared++;
    if (changedSamples.length < 12) {
      changedSamples.push({
        ma_vat_tu: r.ma_vat_tu,
        ten_vat_tu: db.ten_vat_tu,
        gia_cu: oldGia,
        gia_moi: newGia,
      });
    }
  }

  console.log(`File: ${file}`);
  console.log(`Tổng dòng sheet: ${rows.length}`);
  console.log(`Cập nhật: ${updated} | Không đổi: ${unchanged} | Bổ sung giá mới: ${filled} | Xóa giá: ${cleared}`);
  console.log("Mẫu thay đổi:", changedSamples);

  const summary = await client.query(`
    SELECT
      count(*)::int AS tong,
      count(*) FILTER (WHERE don_gia_thiet_thach IS NOT NULL)::int AS co_gia_thiet_thach
    FROM vat_tu
  `);
  console.log("Tổng hợp DB:", summary.rows[0]);

  if (chayThu) {
    await client.query("ROLLBACK");
    console.log("✅ Chạy thử thành công — đã ROLLBACK, DB không thay đổi.");
  } else {
    await client.query("COMMIT");
    console.log("✅ Đã cập nhật đơn giá vật tư proposal Thiết Thạch vào database.");
  }
} catch (e) {
  await client.query("ROLLBACK");
  console.error("❌ Lỗi — đã ROLLBACK:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
