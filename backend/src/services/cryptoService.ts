import crypto from "node:crypto";
import { env } from "../config/env.js";

// AES-256-GCM: cifrado simétrico autenticado. "Simétrico" porque la misma
// clave sirve para cifrar y descifrar (a diferencia de RSA/asimétrico, que
// usa un par clave pública/privada) — apropiado aquí porque quien cifra
// (nuestro propio backend) es el mismo que va a descifrar después, no hay
// necesidad de repartir una clave pública a un tercero. "Autenticado" (el
// modo GCM) porque además de ocultar el valor, genera un "authTag" que
// permite detectar si el dato fue alterado — si alguien tocara el valor
// cifrado directamente en la base de datos, descifrar fallaría en vez de
// devolver silenciosamente basura.
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12; // largo recomendado del IV (vector de inicialización) para GCM

function getKey(): Buffer {
  if (!env.encryptionKey) {
    throw new Error(
      "Falta ENCRYPTION_KEY en el .env. Genera una con: " +
        `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`,
    );
  }
  const key = Buffer.from(env.encryptionKey, "hex");
  if (key.length !== 32) {
    throw new Error("ENCRYPTION_KEY debe ser una cadena hexadecimal de 32 bytes (64 caracteres hex).");
  }
  return key;
}

// Cifra un texto plano (el token de Trello del usuario) antes de guardarlo.
// El IV y el authTag no son secretos — solo la clave lo es — así que van
// concatenados junto con el dato cifrado, separados por ":", para tener todo
// lo necesario para descifrar después en un solo valor de texto.
export function encrypt(plainText: string): string {
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv.toString("hex"), authTag.toString("hex"), encrypted.toString("hex")].join(":");
}

// Descifra un valor generado por encrypt(). Hoy ningún endpoint necesita
// llamar a esto (el token siempre llega en cada request por el header
// x-trello-token — ver docs/como-funciona-registro-de-tiempo.md), pero se
// deja implementado y probado para cuando haga falta (por ejemplo, un futuro
// proceso en segundo plano que necesite el token de un usuario sin depender
// de que esa persona tenga la pestaña abierta).
export function decrypt(cipherText: string): string {
  const [ivHex, authTagHex, dataHex] = cipherText.split(":");
  if (!ivHex || !authTagHex || !dataHex) {
    throw new Error("Formato de texto cifrado inválido — se esperaba 'iv:authTag:datos' en hexadecimal.");
  }

  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
