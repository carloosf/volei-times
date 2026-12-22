import { useEffect, useState } from "react";

function matches(query: string): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(query).matches
    : false;
}

/** Acompanha uma media query (ex.: "(min-width: 1280px)"). */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matches(query));
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(query);
    const handler = () => setOn(mql.matches);
    handler();
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, [query]);
  return on;
}

/** Tela larga (computador): é aqui que o site deixa de ser "o app esticado". */
export const WIDE_QUERY = "(min-width: 1280px)";
export const useWide = () => useMedia(WIDE_QUERY);
