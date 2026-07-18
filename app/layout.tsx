import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./treasury-world.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://treasury-raid.openai.build",
  ),
  title: {
    default: "Treasury Raid — The Living Runway",
    template: "%s · Treasury Raid",
  },
  description:
    "A bright open-world treasury city where invoice timing, settlement, restricted cash, credit covenants and payroll become playable physical systems.",
  applicationName: "Treasury Raid",
  authors: [{ name: "ZLeo", url: "https://github.com/6ZLeo" }],
  creator: "ZLeo",
  keywords: [
    "corporate treasury",
    "cash flow",
    "digital twin",
    "fintech",
    "liquidity risk",
    "OpenAI",
  ],
  openGraph: {
    title: "Treasury Raid — The Living Runway",
    description:
      "Follow money from invoice harbor through reserve locks and credit gates, then protect the Day 28 payroll neighborhood.",
    type: "website",
    images: [{ url: "/og-day.png", width: 1672, height: 941 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Treasury Raid — The Living Runway",
    description: "A playable open-world corporate-liquidity digital twin where the city is the financial model.",
    images: ["/og-day.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('treasury-raid-theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){}",
          }}
        />
      </head>
      <body className={geistSans.variable + " " + geistMono.variable}>
        {children}
      </body>
    </html>
  );
}
