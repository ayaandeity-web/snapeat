import "./globals.css";

export const metadata = { title: "Food Scanner" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-emerald-50 text-gray-900">{children}</body>
    </html>
  );
}
