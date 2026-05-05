import CryptoJS from 'crypto-js';

// Read key and IV from environment variables
const encryptionKey =  '1234567890123456'; // Fallback value if not set
const iv =  '1234567890123456'; // Fallback value if not set

// Decrypt function
const decrypt = (ciphertext, key, iv) => {
    const bytes = CryptoJS.AES.decrypt(ciphertext, CryptoJS.enc.Utf8.parse(key), {
        iv: CryptoJS.enc.Utf8.parse(iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    });
    return bytes.toString(CryptoJS.enc.Utf8);
};

let config = null; // Cached configuration

export const fetchConfig = async () => {
    // Return the cached config if it already exists
    if (config) {
        return config;
    }

    // Fetch the configuration from the server
    const response = await fetch('/config.json');
    console.log('Config response:', response);

    if (!response.ok) {
        throw new Error('Failed to load config');
    }

    // Parse the JSON content from the response
    const encryptedConfig = await response.json();
    //console.log('Encrypted config data:', encryptedConfig);  // Log the actual encrypted config data to verify

    // Decrypt the configuration values
    config = Object.keys(encryptedConfig).reduce((acc, key) => {
        acc[key] = decrypt(encryptedConfig[key], encryptionKey, iv);
        return acc;
    }, {});
    
    console.log('Decrypted config data:', config);  // Log the decrypted config data to verify

    // Augment with values from microfrontends.json (e.g., BACKEND_URL)
    try {
        const mfRes = await fetch('/microfrontends.json');
        if (mfRes.ok) {
            const mf = await mfRes.json();
            if (mf && mf.BACKEND_URL) config.BACKEND_URL = mf.BACKEND_URL;
            if (mf && mf.TB_PAM_LUNA_URL) config.TB_PAM_LUNA_URL = mf.TB_PAM_LUNA_URL;
        }
    } catch (e) {
        console.error('Failed to load microfrontends.json:', e);
    }

    // return [
    //     {"siem": {"comprehensive": "1", "dashboard": "1", "syslog": "1" }},   
    //     {"va": "1"},   
    //     {"patch": "1"},   
    //     {"nac": "1"},   
    //     {"iam": "1"},   
    //     {"ueba": "1"},   
    //     {"pam": "1"},   
    //     {"third": "1"},   
    //     {"soar": "1"},   
    //     {"logs": "1"},
    //     {"tacacs": "1"}
    // ]
    return config;
};
