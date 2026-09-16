const crypto = require('crypto');
const encryptData = {};
const algorithm = 'aes-256-cbc';
/**
 * OpenSSL/Node requires aes-256-cbc key length = 32 bytes.
 * Your env value may be a passphrase of arbitrary length, so we normalize it.
 */
const rawKey = process.env.ENCRYPTION_KEY;
if (!rawKey) {
  throw new Error('Missing ENCRYPTION_KEY environment variable (used for asset encryption)');
}

// If it's a 64-char hex string, treat it as a direct 32-byte key. Otherwise hash to 32 bytes.
const key =
  typeof rawKey === 'string' && /^[0-9a-fA-F]{64}$/.test(rawKey)
    ? Buffer.from(rawKey, 'hex')
    : crypto.createHash('sha256').update(rawKey).digest();

encryptData.decrypt = (data) => {
    try {
      const [ivHex, encryptedText] = data.split(":");
      const iv = Buffer.from(ivHex, "hex");
  
      const decipher = crypto.createDecipheriv(algorithm, key, iv);
      let decrypted = decipher.update(encryptedText, "hex", "utf8");
      decrypted += decipher.final("utf8");
  
      return decrypted;
    } catch (error) {
      // Avoid logging secrets; caller can decide what to do with decryption failures.
      // Keeping message only for easier debugging.
      console.log("ERROR WHILE DECRYPTING PASSWORD", error?.message);
    }
  };
  encryptData.encrypt = (text) => {
    const iv = crypto.randomBytes(16);
  
    const cipher = crypto.createCipheriv(algorithm, key, iv);
    let encrypted = cipher.update(text, "utf8", "hex");
    encrypted += cipher.final("hex");
  
    return iv.toString("hex") + ":" + encrypted;
  };
  module.exports = encryptData;