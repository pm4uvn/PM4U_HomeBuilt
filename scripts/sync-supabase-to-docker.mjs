import "dotenv/config";
import { mkdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const restoreOnly = process.argv.includes("--restore-only");
const sourceUrl = process.env.SUPABASE_SOURCE_URL ?? process.env.DIRECT_URL;
const backupDir = resolve("backups");
const backupFile = resolve(backupDir, "supabase-public-latest.dump");

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    stdio: "inherit",
    shell: false,
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} thất bại với mã ${result.status}`);
  }
}

mkdirSync(backupDir, { recursive: true });

if (!restoreOnly) {
  if (!sourceUrl) {
    throw new Error("Thiếu SUPABASE_SOURCE_URL hoặc DIRECT_URL trong .env");
  }

  console.log("Đang sao lưu schema public từ Supabase...");
  run(
    "docker",
    [
      "run",
      "--rm",
      "--env",
      "SUPABASE_SOURCE_URL",
      "--volume",
      `${backupDir}:/backups`,
      "postgres:17-alpine",
      "sh",
      "-c",
      'pg_dump --dbname="$SUPABASE_SOURCE_URL" --schema=public --format=custom --no-owner --no-acl --file=/backups/supabase-public-latest.dump',
    ],
    { env: { ...process.env, SUPABASE_SOURCE_URL: sourceUrl } },
  );
}

if (!existsSync(backupFile)) {
  throw new Error(`Không tìm thấy backup: ${backupFile}`);
}

console.log("Đang khởi động PostgreSQL local...");
run("docker", ["compose", "up", "-d", "db"]);

console.log("Đang chờ PostgreSQL local sẵn sàng...");
let ready = false;
for (let attempt = 0; attempt < 30; attempt++) {
  const check = spawnSync(
    "docker",
    ["compose", "exec", "-T", "db", "pg_isready", "-U", "pm4u", "-d", "pm4u"],
    { cwd: process.cwd(), stdio: "ignore", shell: false },
  );
  if (check.status === 0) {
    ready = true;
    break;
  }
  await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
}
if (!ready) throw new Error("PostgreSQL local chưa sẵn sàng sau 30 giây");

console.log("Đang thay dữ liệu local bằng bản backup...");
run("docker", [
  "compose", "exec", "-T", "db", "psql", "-U", "pm4u", "-d", "pm4u",
  "-v", "ON_ERROR_STOP=1", "-c", "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;",
]);
run("docker", [
  "compose", "exec", "-T", "db", "pg_restore", "-U", "pm4u", "-d", "pm4u",
  "--no-owner", "--no-acl", "/backups/supabase-public-latest.dump",
]);

console.log("Hoàn tất.");
console.log("DATABASE_URL=postgresql://pm4u:pm4u_local_only@localhost:54322/pm4u");
