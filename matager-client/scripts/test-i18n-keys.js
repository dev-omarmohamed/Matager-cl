const fs = require("fs");
const path = require("path");

// Read src/lib/i18n.ts content
const content = fs.readFileSync(path.join(__dirname, "../src/lib/i18n.ts"), "utf-8");

// Parse en and ar sections
const enStart = content.indexOf("  en: {");
const arStart = content.indexOf("  ar: {");
const end = content.indexOf("export type DashboardTranslations");

if (enStart === -1 || arStart === -1 || end === -1) {
  console.error("Could not find en/ar boundaries");
  process.exit(1);
}

// Evaluate using Function
const code = `
${content.substring(content.indexOf("export const dashboardTranslations = {"), end)}
return dashboardTranslations;
`.replace(/export const dashboardTranslations = /, "const dashboardTranslations = ");

const fn = new Function(code);
const dicts = fn();

function getPaths(obj, prefix = "") {
  let paths = [];
  for (const k of Object.keys(obj)) {
    const next = prefix ? prefix + "." + k : k;
    if (obj[k] && typeof obj[k] === "object" && !Array.isArray(obj[k])) {
      paths.push(...getPaths(obj[k], next));
    } else {
      paths.push(next);
    }
  }
  return paths.sort();
}

const enPaths = getPaths(dicts.en);
const arPaths = getPaths(dicts.ar);

const missingInAr = enPaths.filter(p => !arPaths.includes(p));
const missingInEn = arPaths.filter(p => !enPaths.includes(p));

console.log("En paths count:", enPaths.length);
console.log("Ar paths count:", arPaths.length);

if (missingInAr.length > 0) {
  console.error("Keys missing in AR:", missingInAr);
}
if (missingInEn.length > 0) {
  console.error("Keys missing in EN:", missingInEn);
}

if (missingInAr.length === 0 && missingInEn.length === 0) {
  console.log("SUCCESS: 100% key-set parity between EN and AR (dashboardTranslations)!");
} else {
  process.exit(1);
}

// Also verify storefrontTranslations EN/AR parity
const sfPath = path.join(__dirname, "../src/lib/storefront-i18n.ts");
if (fs.existsSync(sfPath)) {
  const sfContent = fs.readFileSync(sfPath, "utf-8");
  const sfStart = sfContent.indexOf("export const storefrontTranslations = {");
  const sfEnd = sfContent.indexOf("} as const;");
  if (sfStart === -1 || sfEnd === -1) {
    console.error("Could not find storefrontTranslations boundaries");
    process.exit(1);
  }
  const sfCode = `${sfContent.substring(sfStart, sfEnd + 1)}\nreturn storefrontTranslations;`.replace(
    "export const storefrontTranslations = ",
    "const storefrontTranslations = ",
  );
  const sfDicts = new Function(sfCode)();
  const sfEnPaths = getPaths(sfDicts.en);
  const sfArPaths = getPaths(sfDicts.ar);
  const sfMissingAr = sfEnPaths.filter((p) => !sfArPaths.includes(p));
  const sfMissingEn = sfArPaths.filter((p) => !sfEnPaths.includes(p));
  console.log("Storefront EN paths count:", sfEnPaths.length);
  console.log("Storefront AR paths count:", sfArPaths.length);
  if (sfMissingAr.length > 0) console.error("Storefront keys missing in AR:", sfMissingAr);
  if (sfMissingEn.length > 0) console.error("Storefront keys missing in EN:", sfMissingEn);
  if (sfMissingAr.length > 0 || sfMissingEn.length > 0) {
    process.exit(1);
  }
  console.log("SUCCESS: 100% key-set parity between EN and AR (storefrontTranslations)!");
}
process.exit(0);

