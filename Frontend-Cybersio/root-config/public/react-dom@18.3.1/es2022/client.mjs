
import * as __ext_react from 'react';
import * as __ext_react_dom from 'react-dom';
function require(id) {
  if (id === 'react') return __ext_react.default ?? __ext_react;
  if (id === 'react-dom') return __ext_react_dom.default ?? __ext_react_dom;
  throw new Error('Dynamic require of "' + id + '" is not supported');
}

var i=(t=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(t,{get:(e,r)=>(typeof require<"u"?require:e)[r]}):t)(function(t){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+t+'" is not supported')});var a=(t,e)=>()=>(e||t((e={exports:{}}).exports,e),e.exports);var c=a(o=>{var n=i("react-dom");o.createRoot=n.createRoot,o.hydrateRoot=n.hydrateRoot;var u});export default c();
