const EXCLUDED_THIET_THACH_CONTRACT_CODES = new Set([
  "VT038", // Vach kinh co dinh: khong nam trong HĐ CUVTHT 13/10/2026
  "VT123", // Cua cuon cong nghe Duc PM 491 A
  "VT124", // He thong tu dung cua cuon
  "VT125", // Motor cua cuon M500
  "VT126", // Binh luu dien cua cuon
]);

export function isInThietThachMaterialContract(maVatTu: string | null | undefined) {
  return !!maVatTu && !EXCLUDED_THIET_THACH_CONTRACT_CODES.has(maVatTu);
}
