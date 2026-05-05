import Axios from "axios";
import * as ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import CryptoJS from "crypto-js";

import { PASSWORD_VALIDATION, TBXMS_BACKEND_IP } from "../config/Config";
import { HTTP_HEADER_CONFIG } from "../config/Config";

export async function fetchRequisitions(requistion_name) {
  try {
    const config = {
      headers: HTTP_HEADER_CONFIG,
      method: "get",
      url: `${TBXMS_BACKEND_IP}/v2/dashboard/getallrequisitions/${requistion_name}`,
    };
    const response = await Axios(config);
    if (!response.ok) {
      throw new Error("Something went wrong");
    }
    const data = await response.json();
    return data;
  } catch (error) {
    // throw new Error(error)
  }
}

export function range(start, end) {
  const result = [];
  for (let i = start; i < end; i++) {
    result.push(i);
  }
  return result;
}

export function disabledHours() {
  // //console.log(date)
  // if(date === new Date()) {
  const hours = range(0, 24);
  hours.splice(0, new Date().getHours() + 1);
  return hours;
  // }
}
export function disabledMinutes(hour) {
  const minutes = range(0, 60);
  const currentHour = new Date().getHours();
  if (hour < currentHour) {
    return []; // all minutes will show
  } else {
    const currMinute = new Date().getMinutes();
    if (currMinute >= 6) {
      minutes.splice(0, currMinute - 5);
      return minutes;
    }
    return range(0, 60);
  }
}

export const getInterfaceDataChatLabel = (values) => {
  if (values === "Bandwidth InOut") {
    return ["kilobits_in", "kilobits_out"];
  }
  if (
    values === "Discards Percentage" ||
    values === "Errors Percentage InOut"
  ) {
    return ["packets_in", "packets_out"];
  }
};
export const getInterfaceDataChatYAxisLabel = (values) => {
  if (values === "Bandwidth InOut") {
    return "kilobit/sec";
  }
  if (
    values === "Discards Percentage" ||
    values === "Errors Percentage InOut"
  ) {
    return "packet/sec";
  }
};

export const generateReport = (data) => {
  const workbook = new ExcelJS.Workbook(); // Create a new workbook
  for (let i = 0; i < data.interface_data.length; i++) {
    const worksheet_overall = workbook.addWorksheet(
      `${data.interface_data[i].table_name}`
    );
    const headerColObject = Object.keys(data.interface_data[i].graph[0]);
    let colArr = [];
    for (let j = 0; j < headerColObject.length; j++) {
      const obj = {
        header: headerColObject[j].toUpperCase(),
        key: headerColObject[j],
        width: 20,
      };
      colArr.push(obj);
    }
    worksheet_overall.columns = colArr;

    data.interface_data[i].graph.forEach((node) => {
      worksheet_overall.addRow(node); // Add data in worksheet
    });
  }
  workbook.xlsx.writeBuffer().then(function (buffer) {
    const blob = new Blob([buffer], { type: "applicationi/xlsx" });
    saveAs(blob, `${data.interface_name} Report.xlsx`);
  });
};

export const CapitalizeFirstLetter = (str) => {
  if (str !== null && str !== undefined && str !== "") {
    return str.charAt(0).toUpperCase() + str.slice(1);
  } else {
    return str;
  }
};

export const removeHTMLTags = (str) => {
  if (str === null || str === "" || str === undefined) return false;
  else str = str.trim().toString();

  // Regular expression to identify HTML tags in
  // the input string. Replacing the identified
  // HTML tag with a space to preserve spacing between elements
  let result = str.replace(/(<([^>]+)>)/gi, " ");
  // Clean up multiple spaces and trim
  return result.replace(/\s+/g, " ").trim();
};

export const convertCsvContent = (str) => {
  // Use the improved removeHTMLTags function for consistent HTML handling
  let stringWithoutHTML = removeHTMLTags(str);
  if (stringWithoutHTML === false) {
    return '""';
  }
  // Remove line breaks and extra spaces
  let oneLineString = stringWithoutHTML.replace(/\s+/g, " ");
  // Encapsulate content with double quotes to preserve line breaks in CSV
  let csvContent = '"' + oneLineString + '"';
  return csvContent.toString();
};

export const generateRandomAlphanumericPart = (length) => {
  const characters =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * characters.length);
    result += characters.charAt(randomIndex);
  }
  return result;
};

export const generateUniqueRandomString = () => {
  const part1 = generateRandomAlphanumericPart(8);
  const part2 = generateRandomAlphanumericPart(4);
  const part3 = generateRandomAlphanumericPart(6);
  const part4 = generateRandomAlphanumericPart(4);

  const uniqueString = `${part1}-${part2}-${part3}-${part4}`;
  return uniqueString;
};

// Function to convert image to Data URL
export const convertImageToDataURL = async (imageUrl) => {
  try {
    if (imageUrl) {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      const dataUrl = await blobToDataURL(blob);
      // //console.log('Data URL:', dataUrl);
      return dataUrl;
    } else {
      return "";
    }
  } catch (error) {
    console.error("Error fetching or converting image:", error);
    return null;
  }
};

const blobToDataURL = (blob) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

export function convertToUppercase(value) {
  return value.toUpperCase();
}

export const checkPrivilege = (privilege_name, loggedInUserPrivileges) => {
  if (
    loggedInUserPrivileges?.length > 0 &&
    loggedInUserPrivileges.includes(privilege_name)
  ) {
    return true;
  }
  return false;
};

// const history = useHistory();

export const logoutApp = () => {
  //console.log("Logout function called")
  // Perform logout actions here, such as clearing session data, etc.
  // For example, you can clear local storage or session storage
  localStorage.removeItem("access_token");
  localStorage.removeItem("isAdmin");
  localStorage.removeItem("user_info");

  //clear session storage
  sessionStorage.clear();
  window.location.reload();
};

export const validatePassword = (password) => {
  // List of known weak passwords
  const weakPasswords = [
    "password",
    "123456",
    "qwerty",
    "12345678",
    "abc123",
    "password123",
    "letmein",
    "111111",
    "admin",
    "welcome",
    "1234567890",
    "1234567",
    "123123",
    "987654321",
    "iloveyou",
    "Admin@123456789",
    "Text@123456789",
  ];

  // Convert user input to lowercase for case-insensitive matching
  const lowercasePassword = password.toLowerCase();

  // Check if the password is in the list of weak passwords
  if (weakPasswords.includes(lowercasePassword)) {
    return "Weak password detected. Please choose a stronger password.";
  }
  for (var i = 0; i <= 9; i++) {
    var variation1 = "admin" + "@123456789".repeat(i);
    var variation2 = "test" + "@123456789".repeat(i);
    if (lowercasePassword === variation1 || lowercasePassword === variation2) {
      return "Weak password detected. Please choose a stronger password.";
    }
  }
  if (!PASSWORD_VALIDATION.pattern.test(password)) {
    return PASSWORD_VALIDATION.message;
  }
  return true;
};

function getRandomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function generateCaptcha() {
  const operations = ["+", "-"];
  const operation = operations[Math.floor(Math.random() * operations.length)];

  let num1, num2, answer, question;

  if (operation === "+") {
    num1 = getRandomInt(1, 20);
    num2 = getRandomInt(1, 20);
    answer = num1 + num2;
    question = `${num1} + ${num2}`;
  } else {
    // For subtraction, ensure the result is positive
    num1 = getRandomInt(10, 30);
    num2 = getRandomInt(1, num1);
    answer = num1 - num2;
    question = `${num1} - ${num2}`;
  }

  return {
    question,
    answer: answer.toString(),
  };
}

// export const hashPassword = async (password) => {
//   try {
//     // Use argon2-browser for browser-compatible Argon2 hashing
//     const hashedPasssword = await argon2.hash({
//       pass: password,
//       salt: 'cybersio-salt-2024',
//       type: argon2.ArgonType.Argon2id,
//       time: 4,
//       mem: 2 ** 16,
//       hashLen: 32,
//       parallelism: 1,
//     });

//     return hashedPasssword.encoded;
//   } catch (error) {
//     console.error('Error hashing password with Argon2-browser:', error);
//     throw error;
//   }
// };

// export const verifyPassword = async (password, storedHash) => {
//   try {
//     // Check if it's an Argon2 hash (starts with $argon2)
//     if (storedHash.startsWith('$argon2')) {
//       const argon2 = await import('argon2-browser');

//       // Verify password against stored hash
//       const result = await argon2.verify({
//         pass: password,
//         hash: storedHash,
//         type: argon2.ArgonType.Argon2id,
//       });

//       return result;
//     } else {
//       // Fallback for SHA256 hashes (legacy)
//       const hashedPassword = SHA256(password).toString();
//       return hashedPassword === storedHash;
//     }
//   } catch (error) {
//     console.error('Error verifying password:', error);
//     return false;
//   }
// };

// const history = useHistory();

export const logout = () => {
  //console.log("Logout function called")
  // Perform logout actions here, such as clearing session data, etc.
  // For example, you can clear local storage or session storage
  localStorage.removeItem("access_token");
  localStorage.removeItem("isAdmin");
  localStorage.removeItem("user_info");
  window.location.reload();
};

export const getImageExtension = (base64Data) => {
  const header = base64Data.substring(0, 15);
  if (header.includes("png")) {
    return "png";
  } else if (header.includes("jpeg") || header.includes("jpg")) {
    return "jpeg";
  } else {
    return "";
  }
};

export const encrypt_Password = (password) => {
  // Key should be 16, 24, or 32 bytes
  const key = CryptoJS.enc.Utf8.parse("1234567890123456"); // 16 bytes key

  // IV should be 16 bytes
  const iv = CryptoJS.enc.Utf8.parse("1234567890123456"); // 16 bytes IV

  const encrypted = CryptoJS.AES.encrypt(password, key, {
    iv: iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });

  return encrypted.toString(); // Returns encrypted password as a string
};
