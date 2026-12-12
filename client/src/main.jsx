import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router-dom";
import App from "./App";
import { OFFLINE } from "./lib/paths";
import { installOffline } from "./offline/install";
import { idbGet } from "./offline/db";
import OfflineData from "./offline/OfflineData";
import "./index.css";

// GitHub Pages can't route arbitrary paths back to index.html, so the offline
// build keeps the route in the URL hash instead.
const Router = OFFLINE ? HashRouter : BrowserRouter;

async function start() {
  let page = <App />;
  if (OFFLINE) {
    installOffline();
    const meta = await idbGet("meta").catch(() => null);
    if (!meta) page = <OfflineData firstRun />;
  }
  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <Router>{page}</Router>
    </React.StrictMode>
  );
}

start();
