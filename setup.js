#!/usr/bin/env node
const { execSync, spawn } = require("child_process");
const { writeFileSync, mkdirSync, existsSync, readFileSync } = require("fs");

const appName = process.argv[2] || "my-app";

function run(cmd) {
  console.log("▶", cmd);
  execSync(cmd, { stdio: "inherit", shell: true });
}

// parse "v20.11.1" -> [20,11,1]
function parseVersion(versionStr) {
  return versionStr.replace(/^v/, "").split(".").map(Number);
}

// Comprueba / instala / actualiza Node con winget (Windows)
function checkAndUpdateNode() {
  if (process.platform !== "win32") return;

  try {
    const version = execSync("node -v", { encoding: "utf-8" }).trim();
    console.log(`🔍 Node.js detectado: ${version}`);
    const [major, minor] = parseVersion(version);
    if (major > 20 || (major === 20 && minor >= 19)) {
      console.log("✅ Node.js cumple la versión requerida (>=20.19.0).");
      return;
    }
    console.log(`⚠️ Versión de Node.js demasiado antigua (${version}). Actualizando con winget...`);
    run("winget upgrade OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements -h || winget upgrade OpenJS.NodeJS.LTS -y");
    console.log("✅ Node.js actualizado (si winget lo soportó). Reinicia el script si es necesario.");
  } catch (e) {
    console.log("⚠️ Node.js no está instalado. Intentando instalar con winget...");
    try {
      run("winget install OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements -h || winget install OpenJS.NodeJS.LTS -y");
      console.log("✅ Node.js instalado con winget.");
    } catch (err) {
      console.error("❌ No se pudo instalar Node.js automáticamente con winget.");
      console.error("👉 Instálalo manualmente desde: https://nodejs.org/");
      process.exit(1);
    }
  }
}

// Ajusta la política de PowerShell para CurrentUser
function ensureExecutionPolicyCurrentUser() {
  if (process.platform !== "win32") return;

  try {
    const current = execSync('powershell -NoProfile -Command "Get-ExecutionPolicy -Scope CurrentUser"', { encoding: "utf-8" }).trim();
    console.log(`🔍 ExecutionPolicy (CurrentUser): ${current}`);
    if (!["RemoteSigned", "Bypass", "Unrestricted"].includes(current)) {
      console.log("▶ Ajustando ExecutionPolicy a RemoteSigned...");
      execSync('powershell -NoProfile -Command "Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force"', { stdio: "inherit" });
      console.log("✅ ExecutionPolicy ajustada a RemoteSigned.");
    }
  } catch (err) {
    console.warn("⚠️ No se pudo cambiar ExecutionPolicy CurrentUser automáticamente.");
    console.warn("Se usará bypass temporal al arrancar el servidor dev.");
  }
}

checkAndUpdateNode();
ensureExecutionPolicyCurrentUser();

// Crear proyecto Vite y dependencias
run(`npm create vite@latest ${appName} -- --template react-ts`);
process.chdir(appName);

run(`npm install -D tailwindcss @tailwindcss/postcss autoprefixer postcss tailwindcss-animate`);
run(`npm install shadcn@latest`);

writeFileSync(
  "tailwind.config.js",
  `/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: { extend: {} },
  plugins: [require("tailwindcss-animate")],
}
`
);

writeFileSync(
  "postcss.config.js",
  `export default {
  plugins: {
    "@tailwindcss/postcss": {},
  },
}
`
);

if (!existsSync("src")) mkdirSync("src");
writeFileSync(
  "src/index.css",
  `@import "tailwindcss";

@plugin "tailwindcss-animate";

@custom-variant dark (&:is(.dark *));
`
);

const tsconfigPath = "tsconfig.json";
if (existsSync(tsconfigPath)) {
  const tsconfig = JSON.parse(readFileSync(tsconfigPath, "utf-8"));
  tsconfig.compilerOptions = tsconfig.compilerOptions || {};
  tsconfig.compilerOptions.baseUrl = ".";
  tsconfig.compilerOptions.paths = { "@/*": ["./src/*"] };
  writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2));
}

try {
  run(`npx shadcn@latest init -y`);
} catch (e) {
  console.log("⚠️  Aviso: No se pudo ejecutar 'shadcn init'. Puedes correrlo luego con:");
  console.log("   npx shadcn@latest init");
}

// 🔹 Arrancar servidor dev automáticamente con bypass temporal si es necesario
function startDevServer() {
  if (process.platform === "win32") {
    console.log("▶ Arrancando servidor dev (PowerShell bypass temporal)...");
    spawn("powershell", [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      "npm run dev"
    ], { stdio: "inherit" });
  } else {
    console.log("▶ Arrancando servidor dev...");
    run("npm run dev");
  }
}

console.log(`\n✅ Proyecto creado en ${appName}\n`);
startDevServer();