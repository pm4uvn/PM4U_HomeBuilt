"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/interior", label: "Nội thất dự án" },
  { href: "/interior/catalog", label: "📖 Danh mục tham khảo" },
];

export function InteriorTabs() {
  const pathname = usePathname();
  return (
    <div className="inline-flex rounded-lg border border-line overflow-hidden text-[13px] mb-1">
      {TABS.map((tab, index) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`px-3 py-1.5 font-semibold ${index > 0 ? "border-l border-line" : ""} ${
              active ? "bg-brand text-white" : "bg-surface hover:bg-page text-ink-2"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
