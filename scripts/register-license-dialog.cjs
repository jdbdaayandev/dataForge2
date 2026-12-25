const fs = require('node:fs');
const path = 'src/layouts/MenuBar.tsx';
let s = fs.readFileSync(path, 'utf8');
if (s.includes('import LicenseDialog from')) {
  if (!s.includes('<LicenseDialog onClose=') || !s.includes('setLicenseOpen(true)')) throw new Error('Incomplete existing license integration');
  console.log('License dialog already registered'); process.exit(0);
}
function replaceOnce(a,b) {
  if (s.split(a).length !== 2) throw new Error('Expected unique MenuBar anchor: '+a);
  s = s.replace(a,b);
}
replaceOnce('const [active, setActive]', 'const [licenseOpen, setLicenseOpen] = useState(false);\n  const [active, setActive]');
replaceOnce('menu === "Help" ? item(\'help.about\')', 'menu === "Help" ? <>{item(\'help.about\')}<Button variant="ghost" onClick={() => execute(() => setLicenseOpen(true))}><span/>License Management</Button></>');
const dialog = '{licenseOpen && <LicenseDialog onClose={() => setLicenseOpen(false)}/>}';
if (/return\s+<>\s*<nav\b/.test(s)) {
  replaceOnce('</nav>', '</nav>'+dialog);
} else {
  replaceOnce('return <nav className=', 'return <><nav className=');
  replaceOnce('</nav>;', '</nav>'+dialog+'</>;');
}
s = 'import LicenseDialog from "../features/licensing/LicenseDialog";\n'+s;
fs.copyFileSync(path,path+'.phase14.4.1.bak',fs.constants.COPYFILE_EXCL);
fs.writeFileSync(path,s); console.log('License dialog registered');
