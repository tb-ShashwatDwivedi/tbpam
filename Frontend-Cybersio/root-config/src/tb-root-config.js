import { registerApplication, start } from "single-spa";
import {
  constructApplications,
  constructRoutes,
  constructLayoutEngine,
} from "single-spa-layout";
import microfrontendLayout from "./microfrontend-layout.html";
// import "./shared-modules";

const routes = constructRoutes(microfrontendLayout);
const applications = constructApplications({
  routes,
  loadApp({ name }) {
    return import(/* webpackIgnore: true */ name);
  },
});
const layoutEngine = constructLayoutEngine({ routes, applications });

applications.forEach(registerApplication);

// Register root-container-cybersio as a micro-frontend
// registerApplication({
//   name: "@tb/root-container-cybersio",
//   app: () => import("@tb/root-container-cybersio"),
//   activeWhen: ["/"],
// });

// registerApplication({
//   name: "@tb/cybersio-platform-shared",
//   app: () => import("@tb/cybersio-platform-shared"),
//   activeWhen: ["/"],
// });

layoutEngine.activate();
start();

function hideBootstrapSplash() {
  if (window.TbAppSplash && typeof window.TbAppSplash.hide === "function") {
    window.TbAppSplash.hide();
  }
}

window.addEventListener("single-spa:first-mount", hideBootstrapSplash, { once: true });
