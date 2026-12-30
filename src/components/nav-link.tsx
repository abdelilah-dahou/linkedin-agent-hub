"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type NavHref = "/dashboard" | "/dashboard/agents";

export function NavLink({ href, children }: { href: NavHref; children: ReactNode }) {
  return (
    <Link href={href} className="cm-tab" aria-current={usePathname() === href ? "page" : undefined}>
      {children}
    </Link>
  );
}
