// Copia o JS do renderer e os arquivos estáticos para dist/renderer
const fs = require('fs');
const path = require('path');
const out = path.join('dist', 'renderer');
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(path.join(out, 'app'), { recursive: true });
fs.mkdirSync(path.join(out, 'shared'), { recursive: true });
fs.copyFileSync(path.join('dist', '_renderer', 'renderer', 'renderer.js'), path.join(out, 'app', 'renderer.js'));
fs.copyFileSync(path.join('dist', '_renderer', 'shared', 'creation.js'), path.join(out, 'shared', 'creation.js'));
fs.copyFileSync(path.join('dist', '_renderer', 'shared', 'progression.js'), path.join(out, 'shared', 'progression.js'));
fs.copyFileSync(path.join('dist', '_renderer', 'shared', 'inventory.js'), path.join(out, 'shared', 'inventory.js'));
fs.copyFileSync(path.join('src', 'renderer', 'index.html'), path.join(out, 'index.html'));
fs.copyFileSync(path.join('src', 'renderer', 'styles.css'), path.join(out, 'styles.css'));
fs.rmSync(path.join('dist', '_renderer'), { recursive: true, force: true });
