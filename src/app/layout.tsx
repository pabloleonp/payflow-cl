import type { Metadata } from "next";
import { CartProvider } from "@/components/CartProvider";
import { TopNav } from "@/components/TopNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "PayFlow CL — E-Commerce Editorial & Webpay Plus v1.2",
  description:
    "Plataforma de e-commerce y operaciones de pago en Chile con Transbank Webpay Plus REST v1.2, webhooks HMAC-SHA256, máquina de estados e idempotencia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-CL">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#f3f1ed] text-[#1b2232] antialiased">
        <CartProvider>
          <TopNav />
          {children}
        </CartProvider>
      </body>
    </html>
  );
}
