// Jest runs modules as CommonJS without `--experimental-vm-modules`, so a dynamic `import()` left
// in test code throws. `@babel/plugin-transform-modules-commonjs` only rewrites `import()` into
// `require()` when the dynamic-import transform has registered itself on the file, so do that
// registration in the test environment only. Metro keeps handling `import()` in app builds.
function jestDynamicImportToRequire() {
  return {
    name: 'jest-dynamic-import-to-require',
    pre() {
      this.file.set('@babel/plugin-proposal-dynamic-import', '7.0.0');
    },
  };
}

module.exports = function (api) {
  const isTest = api.env('test');
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
    plugins: isTest ? [jestDynamicImportToRequire] : [],
  };
};
