-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "todoCommentId" TEXT;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_todoCommentId_fkey" FOREIGN KEY ("todoCommentId") REFERENCES "TodoComment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
