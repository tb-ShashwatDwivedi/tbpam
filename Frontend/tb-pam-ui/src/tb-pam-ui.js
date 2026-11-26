import React from 'react'
import ReactDOMClient from 'react-dom/client'
import singleSpaReact from 'single-spa-react'
import './utils/api_new'
import App from './App.jsx'
import './index.css'
// require the following modules

const lifecycles = singleSpaReact({
  React,
  ReactDOMClient,
  rootComponent: App,
  errorBoundary(err, info, props) {
    // Customize the root error boundary for your microfrontend here.
    return null;
  },
})

export const { bootstrap, mount, unmount } = lifecycles;
