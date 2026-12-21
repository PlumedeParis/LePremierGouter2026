// Applies the files the admin panel put in updates/ to site-config.json and images/uploads/.
// File format: "LPG1:" + base64(gzip(JSON)) or plain JSON: { v: 1, config: {...}, images: { "images/uploads/x.jpg": "<base64>" } }
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.join(__dirname, "..", "..");
const DIR = path.join(ROOT, "updates");
const IMAGE_RE = /^images\/uploads\/[\w.-]+\.(jpe?g|png|webp)$/i;

function parse(text) {
  text = text.trim();
  if (text.startsWith("LPG1:")) {
    const b64 = text.slice(5).replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(zlib.gunzipSync(Buffer.from(b64, "base64")).toString("utf8"));
  }
  return JSON.parse(text);
}

const files = fs.existsSync(DIR)
  ? fs.readdirSync(DIR).filter((f) => !/^readme\.md$|^\.gitkeep$/i.test(f)).sort()
  : [];
let config = null;

for (const name of files) {
  const file = path.join(DIR, name);
  if (!fs.statSync(file).isFile()) continue;
  try {
    const update = parse(fs.readFileSync(file, "utf8"));
    if (!update || typeof update !== "object" || !update.config || typeof update.config !== "object" || Array.isArray(update.config)) {
      throw new Error("no config inside");
    }
    for (const [p, data] of Object.entries(update.images || {})) {
      if (!IMAGE_RE.test(p) || typeof data !== "string") { console.log(`  skipped image ${p}`); continue; }
      fs.mkdirSync(path.join(ROOT, path.dirname(p)), { recursive: true });
      fs.writeFileSync(path.join(ROOT, p), Buffer.from(data.replace(/^data:[^,]*,/, ""), "base64"));
      console.log(`  image ${p}`);
    }
    config = update.config; // files are named by date: the last one wins
    console.log(`applied ${name}`);
  } catch (e) {
    console.log(`ignored ${name}: ${e.message}`);
  }
  fs.unlinkSync(file);
}

if (config) fs.writeFileSync(path.join(ROOT, "site-config.json"), JSON.stringify(config, null, 2) + "\n");
console.log(files.length ? `${files.length} update file(s) processed` : "nothing to apply");
