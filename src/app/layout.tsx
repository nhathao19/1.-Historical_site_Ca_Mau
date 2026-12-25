import type { Metadata } from "next";
import "./globals.css";
import "./stitch-fonts.css";

export const metadata: Metadata = {
  title: "Historical site Ca Mau",
  description: "Nền tảng tìm hiểu các di tích lịch sử tại Cà Mau.",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32" },
    ],
    shortcut: "/favicon.ico",
  },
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
