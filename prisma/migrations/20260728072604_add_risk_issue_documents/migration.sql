-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "issueLogId" TEXT,
ADD COLUMN     "riskMitigationActionId" TEXT;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_riskMitigationActionId_fkey" FOREIGN KEY ("riskMitigationActionId") REFERENCES "RiskMitigationAction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_issueLogId_fkey" FOREIGN KEY ("issueLogId") REFERENCES "IssueLog"("id") ON DELETE SET NULL ON UPDATE CASCADE;
