"use client";

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background print:hidden"
    >
      Imprimir / Guardar PDF
    </button>
  );
}
