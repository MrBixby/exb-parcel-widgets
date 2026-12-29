// Builds each widget in the format Experience Builder loads (SystemJS modules),
// without needing the Developer Edition installed.
const fs = require('fs')
const path = require('path')

const build = name => {
  const src = path.join(__dirname, 'widgets-src', name)
  const out = path.join(__dirname, 'docs', 'widgets', name)
  return {
    name,
    entry: {
      'runtime/widget': path.join(src, 'src/runtime/widget.tsx'),
      'setting/setting': path.join(src, 'src/setting/setting.tsx')
    },
    output: { path: path.join(out, 'dist'), filename: '[name].js', library: { type: 'system' }, publicPath: '', clean: true },
    resolve: {
      extensions: ['.tsx', '.ts', '.js'],
      // Optional parts of jsPDF (HTML and SVG conversion) that the report does not use.
      alias: { html2canvas: false, dompurify: false, canvg: false }
    },
    module: {
      // One file per widget: Experience Builder does not know where to find extra chunks.
      parser: { javascript: { dynamicImportMode: 'eager' } },
      rules: [
        { test: /\.tsx?$/, loader: 'ts-loader', options: { transpileOnly: true } },
        { test: /\.png$/, type: 'asset/inline' }
      ]
    },
    // Experience Builder supplies these at run time.
    externalsType: 'system',
    externals: [({ request }, done) => /^(jimu-|esri\/)/.test(request) ? done(null, request) : done()],
    performance: { hints: false },
    plugins: [{
      apply: compiler => compiler.hooks.afterEmit.tap('copy-static', () => {
        for (const f of ['manifest.json', 'config.json', 'icon.svg']) fs.copyFileSync(path.join(src, f), path.join(out, f))
      })
    }]
  }
}

module.exports = ['public-notification', 'parcel-report', 'property-report', 'property-report-related'].map(build)
