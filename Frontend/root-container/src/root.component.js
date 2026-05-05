import React from "react";
import {
  SharedUserProvider,
  SharedThemeProvider,
} from "@tb/cybersio-platform-shared";
import App from "./App";
import "./index.css";

export default function Root(props) {
  return (
    <SharedUserProvider>
      <SharedThemeProvider>
        <App />
      </SharedThemeProvider>
    </SharedUserProvider>
  );
}
