import type { Metadata } from "next";
import VoicePresentation from "@/components/dc/voice-presentation";

export const metadata: Metadata = {
  title: "TrazaX · Presentación de pedidos por voz",
  description: "Pedidos, stock, ubicaciones y confirmación por voz en vivo.",
};

export default function PresentationPage() {
  return (
    <main className="flex flex-1 flex-col">
      <h1 className="sr-only">TrazaX · Pedidos por voz en vivo</h1>
      <VoicePresentation />
    </main>
  );
}
