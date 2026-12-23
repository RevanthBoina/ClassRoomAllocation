import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClassRoomAllocation",
  description: "University classroom allocation and timetable publication",
};

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
