import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SolWatch Agent",
  description: "Plain-English risk and activity alerts for tokens in a Solana wallet, using CoinGecko and Solana RPC.",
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
