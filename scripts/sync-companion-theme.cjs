const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
// Ship the same presentation assets without including the main application.
const css = ['globals.css', 'dashboard.css'].map((name) => fs.readFileSync(path.join(root, 'src', 'app', name), 'utf8')).join('\n');
fs.writeFileSync(path.join(root, 'companion', 'studio-theme.css'), css);
const assets = ['workflow-studio-logo.png', 'workflow-studio-favicon.png', 'fonts/InterVariable.woff2', 'fonts/Inter-OFL.txt'];
for (const name of assets) {
  const destination = path.join(root, 'companion', 'public', name);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(root, 'public', name), destination);
}
