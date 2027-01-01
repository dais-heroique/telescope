"use client";
import { ThemeProvider } from "next-themes";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { Avis } from "@/components/ui/avis";
import { avis } from "@/lib/avis";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({
      defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: 1 } },
      mutationCache: new MutationCache({ onError: (e) => avis(e.message) }), // un enregistrement refusé se voit toujours
    }),
  );
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={client}>{children}<Avis /></QueryClientProvider>
    </ThemeProvider>
  );
}
