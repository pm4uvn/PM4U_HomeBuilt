ALTER TYPE "ContractCategory" ADD VALUE IF NOT EXISTS 'DESIGN';

UPDATE "Contract" c
SET "category" = 'DESIGN'::"ContractCategory"
FROM "Vendor" v
WHERE v.id = c."vendorId"
  AND (
    v.type = 'DESIGN'
    OR lower(c.title) LIKE '%thiết kế%'
    OR lower(c.title) LIKE '%thiet ke%'
  );
