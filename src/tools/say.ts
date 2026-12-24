// The words around the tools in the reader's language. The app is in English;
// the landing page gives its own.
import { createContext, useContext } from "react";

export type Say = (english: string) => string;
export const Saying = createContext<Say>((english) => english);
export const useSay = () => useContext(Saying);
