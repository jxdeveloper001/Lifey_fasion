"use client";

// The Lifey app (src/lifey/App.tsx, verbatim from the Lifey Space) reads
// localStorage and the URL hash at first render, exactly as it does in
// the Space, so it mounts client-only — no server rendering, no UI of
// its own here.
import dynamic from "next/dynamic";

const App = dynamic(() => import("../lifey/App").then((m) => m.App), { ssr: false });

export function LifeyClient() {
  return <App />;
}
