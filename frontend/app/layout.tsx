import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/toast";

export const metadata: Metadata = {
  title: "CodePilot AI — Your AI Engineering Copilot",
  description:
    "Understand entire codebases, investigate bugs, generate implementation plans, write tests, and ship better software with an intelligent engineering agent.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
