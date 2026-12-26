import ts from "typescript";
import fs from "node:fs";
import prettier from "prettier";
const root = "packages/shared/src/",
  types = new Map(),
  done = new Set();
let source = "import {z} from 'zod'\n",
  exports = "";
for (const file of fs.readdirSync(root + "types")) {
  const tree = ts.createSourceFile(
    file,
    fs.readFileSync(root + "types/" + file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  exports += "export * from './types/" + file.slice(0, -3) + "'\n";
  for (const s of tree.statements)
    if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s))
      types.set(s.name.text, s.type ?? s);
}
function ref(name) {
  if (!done.has(name)) {
    done.add(name);
    const body = emit(types.get(name));
    source += "export const " + name + "Schema = " + body + "\n";
  }
  return name + "Schema";
}
function emit(n) {
  if (n.members)
    return (
      "z.object({" +
      n.members
        .map(
          (m) =>
            m.name.getText() +
            ":" +
            emit(m.type) +
            (m.questionToken ? ".optional()" : ""),
        )
        .join(",") +
      "}).strict()"
    );
  if (n.types) return "z.union([" + n.types.map(emit) + "])";
  if (ts.isArrayTypeNode(n)) return "z.array(" + emit(n.elementType) + ")";
  if (ts.isLiteralTypeNode(n)) return "z.literal(" + n.getText() + ")";
  if (n.typeName) {
    const name = n.typeName.text;
    if (name === "Array") return "z.array(" + emit(n.typeArguments[0]) + ")";
    if (name === "Record") {
      const [key, val] = n.typeArguments;
      const keys = types.get(key.getText())?.types;
      if (keys)
        return (
          "z.object({" +
          keys.map((k) => k.getText() + ":" + emit(val)).join(",") +
          "}).strict()"
        );
      return (
        "z.record(" +
        (key.getText() === "number" ? "z.coerce.number()" : emit(key)) +
        "," +
        emit(val) +
        ")"
      );
    }
    if (name === "Partial") return emit(n.typeArguments[0]) + ".partial()";
    return ref(name);
  }
  return (
    "z." + n.getText() + "()" + (n.getText() === "number" ? ".finite()" : "")
  );
}
for (const name of types.keys()) ref(name);
fs.writeFileSync(
  root + "zod/contracts.ts",
  await prettier.format(source, { parser: "typescript" }),
);
fs.writeFileSync(root + "types.ts", exports);
