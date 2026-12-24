"use client";

import React, { createContext, useContext, useEffect, startTransition, useState } from "react";
import { dictionary, DictKey, Lang } from "./dictionary";

interface LangCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: DictKey) => string;
}

const Ctx = createContext<LangCtx>({
  lang: "en",
  setLang: () => {},
  t: (k) => dictionary.en[k],
});

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const saved =
      typeof window !== "undefined"
        ? (window.localStorage.getItem("ipovala-lang") as Lang | null)
        : null;
    if (saved === "en" || saved === "gu") startTransition(() => setLangState(saved));
  }, []);

  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      window.localStorage.setItem("ipovala-lang", l);
    } catch {}
  };

  const t = (key: DictKey) => dictionary[lang][key] ?? dictionary.en[key];

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  return useContext(Ctx);
}
