import React, { createContext, useContext, useState } from "react";

const RealmContext = createContext({ realm: "demo", setRealm: () => {} });

export function RealmProvider({ children }) {
  const [realm, setRealm] = useState("demo");

  return (
    <RealmContext.Provider value={{ realm, setRealm }}>
      {children}
    </RealmContext.Provider>
  );
}

export function useRealm() {
  return useContext(RealmContext);
}
