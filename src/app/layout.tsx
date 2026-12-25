import type { Metadata } from "next";
import "./globals.css";
import "./stitch-fonts.css";

export const metadata: Metadata = {
  title: "Historical site Ca Mau",
  description: "Nền tảng tìm hiểu các di tích lịch sử tại Cà Mau.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
