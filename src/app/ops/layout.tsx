import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lead desk",
  robots: { index: false, follow: false },
  manifest: "/ops.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Lead Desk",
    statusBarStyle: "black-translucent",
  },
};

export default function OpsLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-svh bg-void text-pearl">{children}</div>;
}
