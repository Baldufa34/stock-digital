import "@fontsource-variable/dm-sans";
import React from "react";
import { createRoot } from "react-dom/client";
import { StockDigital } from "./components/generated/StockDigital";
window.stockCloud = true;
window.stockReader = async (video, found) => {
  const { BrowserMultiFormatReader } = await import("@zxing/browser");
  const reader = new BrowserMultiFormatReader();
  return reader.decodeFromVideoElement(video, (result) => {
    if (result) found(result.getText());
  });
};
createRoot(document.querySelector("#root")).render(<StockDigital />);
