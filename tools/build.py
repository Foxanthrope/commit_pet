"""Joins the app's sources into one file the tests can boot with a fake BUSY Bar (imports and exports removed)."""
import re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
ORDER = ["pixfont", "texts", "pet", "sprites", "github", "demo", "main"]
out = ["export function boot(env: any) {",
       "const { device, listen, fetch, localStorage, setTimeout, setInterval, clearTimeout, clearInterval, console, Date, generateXpm2, loadValues } = env;",
       "const manifest = { id: 'app.foxanthrope.commit_pet' };",
       "type SettingsValues = Record<string, unknown>;"]
for name in ORDER:
    src = (ROOT / "src" / f"{name}.ts").read_text(encoding="utf-8")
    src = re.sub(r'^import[\s\S]*?from\s+"[^"]+";\s*$', "", src, flags=re.M)
    src = re.sub(r'^export (?=(const|function|type|async|let|class|interface))', "", src, flags=re.M)
    if name == "main":
        src = src.replace("\nmain();", "\nmain();\nreturn { state, shown, pets: () => pets, refresh, tick, flush };")
    out.append(f"// ---- {name}.ts\n{src}")
out.append("}")
# by default into dist/ (kept out of git); the tests can give another path
dest = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist" / "test-bundle.ts"
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_text("\n".join(out), encoding="utf-8")
print("built", dest, dest.stat().st_size, "bytes")
