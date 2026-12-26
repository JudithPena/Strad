import ts from "typescript";
import fs from "node:fs";
for (const root of ["apps", "packages", "modules"])
  for (const file of fs.readdirSync(root, { recursive: true })) {
    if (!/\.tsx?$/.test(file) || /node_modules|dist\//.test(file)) continue;
    const path = root + "/" + file,
      text = fs.readFileSync(path, "utf8");
    function walk(n) {
      if (n.kind === ts.SyntaxKind.AnyKeyword) throw Error(path);
      ts.forEachChild(n, walk);
    }
    walk(ts.createSourceFile(path, text, ts.ScriptTarget.Latest));
    if (
      /@ts-ignore/.test(text) ||
      (root === "packages" &&
        file.startsWith("engine/") &&
        /Math\.random/.test(text))
    )
      throw Error(path);
  }
