import "./globals.css";

export const metadata = { title: "Snap Eats" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-orange-50 text-slate-900">{children}</body>
    </html>
  );
}
