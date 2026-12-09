import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SolWatch Agent",
  description: "Read a Solana wallet, price its tokens with CoinGecko, and explain the alerts.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <footer className="border-t border-zinc-800 py-6 text-center text-sm text-zinc-400">
          Not financial advice. Data: CoinGecko API + Solana RPC.
        </footer>
      </body>
    </html>
  );
}
