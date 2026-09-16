const { AsyncLocalStorage } = require('async_hooks');

const als = new AsyncLocalStorage();

const run = (data, next) => als.run(data || {}, next);
const get = (key) => {
  const store = als.getStore();
  return store ? store[key] : undefined;
};
const set = (key, value) => {
  const store = als.getStore();
  if (store) store[key] = value;
};

module.exports = { run, get, set };
