// import { registerApplication } from "single-spa";

// // Shared module loaders
// export const sharedModules = {
//   // React ecosystem
//   react: () => import("react"),
//   "react-dom": () => import("react-dom"),
//   "react-router-dom": () => import("react-router-dom"),
//   "react-redux": () => import("react-redux"),
//   "@reduxjs/toolkit": () => import("@reduxjs/toolkit"),

//   // MUI v4
//   "@material-ui/core": () => import("@material-ui/core"),
//   "@material-ui/icons": () => import("@material-ui/icons"),
//   "@material-ui/styles": () => import("@material-ui/styles"),

//   // MUI v5+ (from @mui/*)
//   "@mui/material": () => import("@mui/material"),
//   "@mui/icons-material": () => import("@mui/icons-material"),
//   "@mui/lab": () => import("@mui/lab"),
//   "@mui/system": () => import("@mui/system"),
//   "@mui/x-data-grid": () => import("@mui/x-data-grid"),
//   "@mui/x-data-grid-pro": () => import("@mui/x-data-grid-pro"),
//   "@mui/x-date-pickers": () => import("@mui/x-date-pickers"),

//   // Emotion (required by MUI v5)
//   "@emotion/react": () => import("@emotion/react"),
//   "@emotion/styled": () => import("@emotion/styled"),

//   // Other shared UI
//   "mui-datatables": () => import("mui-datatables")
// };

// // // Register them with single-spa
// // Object.entries(sharedModules).forEach(([name, loader]) => {
// //   registerApplication({
// //     name,
// //     app: loader,
// //     activeWhen: () => true, // Always active, loaded once
// //   });
// // });
