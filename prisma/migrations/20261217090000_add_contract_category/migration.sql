DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ContractCategory') THEN
    CREATE TYPE "ContractCategory" AS ENUM ('ROUGH', 'FINISHING', 'INTERIOR', 'ELECTRONICS', 'OTHER');
  END IF;
END $$;

ALTER TABLE "Contract"
ADD COLUMN IF NOT EXISTS "category" "ContractCategory" NOT NULL DEFAULT 'OTHER';

UPDATE "Contract" c
SET "category" = CASE
  WHEN c.code = 'DH-DMCL-12122026'
    OR lower(c.title) LIKE '%điện máy%'
    OR lower(c.title) LIKE '%dien may%'
    OR lower(c.title) LIKE '%thiết bị điện tử%'
    OR lower(c.title) LIKE '%thiet bi dien tu%'
    THEN 'ELECTRONICS'::"ContractCategory"
  WHEN v.type = 'INTERIOR'
    OR lower(c.title) LIKE '%nội thất%'
    OR lower(c.title) LIKE '%noi that%'
    THEN 'INTERIOR'::"ContractCategory"
  WHEN v.type IN ('PILING', 'STRUCTURE')
    OR lower(c.title) LIKE '%phần thô%'
    OR lower(c.title) LIKE '%phan tho%'
    OR lower(c.title) LIKE '%ép cọc%'
    OR lower(c.title) LIKE '%ep coc%'
    THEN 'ROUGH'::"ContractCategory"
  WHEN v.type IN ('FINISHING', 'MATERIAL_SUPPLIER')
    THEN 'FINISHING'::"ContractCategory"
  ELSE 'OTHER'::"ContractCategory"
END
FROM "Vendor" v
WHERE v.id = c."vendorId";
