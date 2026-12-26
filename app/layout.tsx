import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-geist" });

export const metadata: Metadata = {
  title: "Company story from MCA filings",
  description: "Revenue, profit, key events and data issues, read from a company's MCA filings.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={geist.variable}>
      <body>
        <header className="site-header">
          <div className="container">
            <a href="/" className="wordmark">FileSure</a>
          </div>
        </header>
        {children}
        <footer className="site-footer">
          <div className="container">
            Based only on the filings in this file. It has no balance sheet, so it can&apos;t show debts, cash or net worth.
          </div>
        </footer>
      </body>
    </html>
  );
}
