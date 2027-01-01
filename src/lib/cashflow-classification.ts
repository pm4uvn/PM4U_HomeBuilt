type ContractLike = {
  code?: string | null;
  title?: string | null;
  contractValue?: unknown;
  vendor?: {
    name?: string | null;
    type?: string | null;
  } | null;
};

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

/**
 * Hop dong cung ung vat tu hoan thien la phan phap ly/thanh toan cua bao gia
 * vat tu. Gia tri nay da duoc quan ly o Dong tien 2, nen khong cong vao
 * Dong tien 1 de tranh nhan doi tong ngan sach.
 */
export function isMaterialSupplyContract(contract: ContractLike) {
  const haystack = normalize(
    [contract.code, contract.title, contract.vendor?.name, contract.vendor?.type]
      .filter(Boolean)
      .join(" "),
  );
  const contractValue = Number(contract.contractValue ?? 0);
  const isThietThachFinishing =
    haystack.includes("thiet thach") &&
    haystack.includes("finishing") &&
    contractValue >= 100_000_000;

  return (
    haystack.includes("cuvtht") ||
    haystack.includes("hdtcht") ||
    haystack.includes("cung ung vat tu hoan thien") ||
    haystack.includes("cung ung hoan thien") ||
    haystack.includes("vat tu hoan thien") ||
    (isThietThachFinishing && haystack.includes("thi cong hoan thien"))
  );
}
