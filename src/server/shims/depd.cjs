'use strict';

/**
 * Cloudflare Workers stand-in for the `depd` package (used by Express and
 * body-parser). The real package builds wrapper functions with `new Function`,
 * which Workers forbid. Same API; deprecation notices are simply not printed.
 */
function depd(namespace) {
  function deprecate() {}

  deprecate._file = undefined;
  deprecate._ignored = true;
  deprecate._namespace = namespace;
  deprecate._traced = false;
  deprecate._warned = Object.create(null);

  deprecate.function = function wrapfunction(fn) {
    if (typeof fn !== 'function') throw new TypeError('argument fn must be a function');
    return fn;
  };

  deprecate.property = function wrapproperty(obj, prop) {
    if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) {
      throw new TypeError('argument obj must be object');
    }
    if (!Object.getOwnPropertyDescriptor(obj, prop)) {
      throw new TypeError('must call property on owner object');
    }
  };

  return deprecate;
}

module.exports = depd;
