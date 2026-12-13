import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

// no @latest in CDN url (breaks on upstream release) and no HuggingFace (downtime broke scanner)

const REPO = new URL("../", import.meta.url);
const PADDLE = readFileSync(new URL("deploy/js/repositories/paddle.repository.js", REPO), "utf8");

describe("modelos de OCR servidos por nosotros", () => {
    test("la librería y onnxruntime-web wasm se sirven en local desde deploy/js/paddle/", () => {
        assert.equal(/https:\/\/esm\.sh\//.test(PADDLE), false, "sigue apuntando a esm.sh");
        assert.match(PADDLE, /\.\.\/paddle\/paddle-ocr\.min\.js/);
        for (const f of ["paddle-ocr.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
            const { size } = statSync(new URL(`deploy/js/paddle/${f}`, REPO));
            assert.equal(size > 10_000, true, `${f} es demasiado pequeño: ${size}`);
        }
    });

    test("los modelos apuntan a assets/ locales, no a un host de terceros", () => {
        for (const clave of ["detection", "recognition", "charactersDictionary"]) {
            const m = new RegExp(`${clave}:\\s*"([^"]+)"`).exec(PADDLE);
            assert.notEqual(m, null, `no se declara ${clave}`);
            assert.equal(m[1].startsWith("assets/ocr/"), true, `${clave} no es local: ${m[1]}`);
        }
        assert.equal(/huggingface\.co/.test(PADDLE), false, "sigue habiendo una URL de HuggingFace");
    });

    test("los tres ficheros están en deploy/ y pesan lo que deben", () => {
        const esperado = {
            "PP-OCRv6_tiny_det.ort": 1_500_000,
            "PP-OCRv6_tiny_rec.ort": 4_000_000,
            "ppocrv6_tiny_dict.txt": 20_000,
        };
        for (const [nombre, minimo] of Object.entries(esperado)) {
            const { size } = statSync(new URL(`deploy/assets/ocr/${nombre}`, REPO));
            assert.equal(size > minimo, true, `${nombre} pesa ${size}, esperaba más de ${minimo}`);
        }
    });

    test("el despliegue los publica y los cachea como inmutables", () => {
        const headers = readFileSync(new URL("deploy/_headers", REPO), "utf8");
        assert.match(headers, /\/assets\/\*\.ort\s*\n\s*Cache-Control: public, max-age=31536000, immutable/);
        const build = readFileSync(new URL("scripts-actu/build-dist.mjs", REPO), "utf8");
        assert.equal(/\.ort/.test(build), false, "el build excluye los .ort del publicado");
    });
});
