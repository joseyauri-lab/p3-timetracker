import assert from "node:assert/strict";
import { test } from "node:test";
import { ERROR_CODES } from "../../backend/src/errorCodes.ts";
import { en } from "../src/i18n/en.ts";
import { es } from "../src/i18n/es.ts";
import { fr } from "../src/i18n/fr.ts";

type Tree = { [key: string]: string | ((...args: never[]) => string) | Tree };

// Todos los textos por su ruta ("task.start"). A los que reciben un dato se les pasa una
// marca, para ver que cada idioma la use.
function flatten(tree: Tree, prefix = ""): Map<string, string> {
  return new Map(
    Object.entries(tree).flatMap(([key, value]): [string, string][] => {
      const path = prefix + key;
      if (typeof value === "string") return [[path, value]];
      if (typeof value === "function") return [[path, value("§" as never)]];
      return [...flatten(value, `${path}.`)];
    }),
  );
}

const english = flatten(en);

for (const [name, messages] of Object.entries({ fr, es })) {
  test(`${name}: están todos los textos, sin vacíos y con los mismos datos`, () => {
    const texts = flatten(messages);
    assert.deepEqual([...texts.keys()].sort(), [...english.keys()].sort());
    for (const [path, text] of texts) {
      assert.ok(text.trim(), `${path} está vacío`);
      assert.equal(
        text.includes("§"),
        english.get(path)!.includes("§"),
        `${path} no usa el dato que recibe`,
      );
    }
  });
}

test("cada error que manda el servidor tiene su texto", () => {
  assert.deepEqual(
    ERROR_CODES.filter((code) => !(code in en.errors)),
    [],
  );
});
