import { createContext, useContext } from "react";

export const ReducedMotion = createContext(false);
export const useCashflowReducedMotion = () => useContext(ReducedMotion);
export const PrivacyMode = createContext(false);
