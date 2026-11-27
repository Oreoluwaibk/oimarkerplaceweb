import type { Metadata } from "next";
import type { ReactNode } from "react";

import { BackendReady } from "@/components/backend";
import { RoleSwitcher } from "@/components/role-switcher";

import "./globals.css";

export const metadata: Metadata = {
  title: "Oi Marketplace",
  description: "Hyperlocal supermarket delivery across Lagos.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <BackendReady />
        <RoleSwitcher />
        {children}
      </body>
    </html>
  );
}
