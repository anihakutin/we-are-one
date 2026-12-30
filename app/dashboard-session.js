"use client";
import { createContext, useState } from "react";
import { useAuth } from "@clerk/nextjs";

export const DashboardContext = createContext(null);
export default function DashboardSession({ children }) {
  const { sessionId, userId } = useAuth();
  return <Session key={sessionId || userId || "guest"}>{children}</Session>;
}
function Session({ children }) {
  const state = useState(null);
  return (
    <DashboardContext.Provider value={state}>
      {children}
    </DashboardContext.Provider>
  );
}
