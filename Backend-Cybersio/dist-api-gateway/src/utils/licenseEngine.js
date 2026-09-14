// const cron = require("node-cron");
// // const db = require("../config/db");
// const { query } = require('../database/db');
// const { sendLicenseAlertEmail } = require("./notification");

// const DAY = 24 * 60 * 60 * 1000;
// const GRACE_DAYS = 7;
// const WARNING_DAYS = 7;

// const timeFromEnv = process.env.SCHEDULE_TIME; // e.g. "12:23"
// const timezone = process.env.TIMEZONE;

// const startLicenseCron = () => {
//   if (!timeFromEnv) {
//     console.warn("⏰ License cron not started: SCHEDULE_TIME is not defined");
//     return;
//   }

//   const [hour, minute] = timeFromEnv.split(":");
//   const cronExpression = `${minute} ${hour} * * *`;
//   console.log("cronExpression", cronExpression);

//   cron.schedule(
//     cronExpression,
//     async () => {
//       try {
//         await runLicenseCheck();
//       } catch (error) {
//         console.error("❌ License cron error:", error);
//       }
//     },
//     {
//       timezone: timezone
//     }
//   );
// };




// async function runLicenseCheck() {

//   const result = await query(`
//     SELECT *
//     FROM product_licenses
//     WHERE status <> 'revoked'
//       AND end_date IS NOT NULL
//   `);

//   const now = new Date();

//   for (const license of result.rows) {

//     const expiry = new Date(license.end_date);
//     const warningDate = new Date(expiry.getTime() - WARNING_DAYS * DAY);
//     const graceEnd = new Date(expiry.getTime() + GRACE_DAYS * DAY);

//     const daysToExpiry = Math.ceil((expiry - now) / DAY);
//     const graceLeft = Math.ceil((graceEnd - now) / DAY);

//     // ====================================================
//     // 1️⃣ 7 DAYS BEFORE EXPIRY (ONCE)
//     // ====================================================
//     if (
//       now >= warningDate &&
//       now < expiry &&
//       !license.warning_sent
//     ) {

//       await sendLicenseAlertEmail({
//         customerName: "Admin",
//         daysLeft: Math.max(daysToExpiry, 0),
//         type: "warning"
//       });

//       await query(
//         `UPDATE product_licenses 
//          SET warning_sent = TRUE,
//              updated_at = NOW()
//          WHERE license_id = $1`,
//         [license.license_id],
//         { isWrite: true }
//       );
//     }

//     // ====================================================
//     // 2️⃣ FIRST DAY OF EXPIRY (START GRACE ONCE)
//     // ====================================================
//     if (
//       now >= expiry &&
//       now < graceEnd &&
//       !license.expiry_notified
//     ) {

//       await sendLicenseAlertEmail({
//         customerName: "Admin",
//         daysLeft: GRACE_DAYS,
//         type: "grace"
//       });

//       await query(
//         `UPDATE product_licenses 
//          SET expiry_notified = TRUE,
//              updated_at = NOW()
//          WHERE license_id = $1`,
//         [license.license_id],
//         { isWrite: true }
//       );
//     }

//     // ====================================================
//     // 3️⃣ DAILY REMINDER DURING GRACE (AFTER FIRST DAY)
//     // ====================================================
//     if (
//       now > expiry &&
//       now < graceEnd &&
//       license.expiry_notified
//     ) {

//       await sendLicenseAlertEmail({
//         customerName: "Admin",
//         daysLeft: Math.max(graceLeft, 0),
//         type: "grace"
//       });
//     }

//     // ====================================================
//     // 4️⃣ AFTER GRACE → FINAL (ONCE)
//     // ====================================================
//     if (
//       now >= graceEnd &&
//       !license.closure_notified
//     ) {

//       await sendLicenseAlertEmail({
//         customerName: "Admin",
//         type: "final"
//       });

//       await query(
//         `UPDATE product_licenses
//          SET status = 'expired',
//              closure_notified = TRUE,
//              updated_at = NOW()
//          WHERE license_id = $1`,
//         [license.license_id],
//         { isWrite: true }
//       );
//     }
//   }
// }
// module.exports = startLicenseCron;



const cron = require("node-cron");
const { query } = require("../database/db");
const { sendLicenseAlertEmail } = require("./notification");

const DAY = 24 * 60 * 60 * 1000;
const WARNING_DAYS = 7;

const timeFromEnv = process.env.SCHEDULE_TIME; // "12:23"
const timezone = process.env.TIMEZONE;

const startLicenseCron = () => {
  if (!timeFromEnv) {
    console.warn("⏰ License cron not started: SCHEDULE_TIME is not defined");
    return;
  }

  const [hour, minute] = timeFromEnv.split(":");
  const cronExpression = `${minute} ${hour} * * *`;

  console.log("✅ License cron started:", cronExpression);

  cron.schedule(
    cronExpression,
    async () => {
      try {
        await runLicenseCheck();
      } catch (error) {
        console.error("❌ License cron error:", error);
      }
    },
    { timezone }
  );
};

function toDateString(value) {
  if (!value) return null;
  return new Date(value).toISOString().split("T")[0];
}

async function runLicenseCheck() {
  const result = await query(`
    SELECT l.*, p.name AS product_name
    FROM product_licenses l
    INNER JOIN products p ON l.product_id = p.product_id
    WHERE l.status IN ('issued','active','validated')
      AND l.end_date IS NOT NULL
  `);

  const now = new Date();
  const today = toDateString(now);
console.log("-----------------today--------------------",today);
console.log("-----------------result.rows--------------------",result.rows);
  for (const license of result.rows) {
    try {
      const productName = license.product_name;
      const expiry = new Date(license.end_date);

      // ✅ use DB value (important fix)
      const graceEnd = new Date(license.grace_end_date);

      const warningDate = new Date(expiry.getTime() - WARNING_DAYS * DAY);

      const daysToExpiry = Math.ceil((expiry - now) / DAY);
      const graceLeft = Math.ceil((graceEnd - now) / DAY);

      // ====================================================
      // 1️⃣ WARNING (ONCE)
      // ====================================================
      if (
        now >= warningDate &&
        now < expiry &&
        !license.warning_sent
      ) {
        await sendLicenseAlertEmail({
          customerName: "Admin",
          productName,
          daysLeft: Math.max(daysToExpiry, 0),
          type: "warning"
        });

        await query(
          `UPDATE product_licenses 
           SET warning_sent = TRUE,
               updated_at = NOW()
           WHERE license_id = $1`,
          [license.license_id],
          { isWrite: true }
        );
      }

      // ====================================================
      // 2️⃣ GRACE START (ONCE)
      // ====================================================
      if (
        now >= expiry &&
        now < graceEnd &&
        !license.expiry_notified
      ) {
        await sendLicenseAlertEmail({
          customerName: "Admin",
          productName,
          daysLeft: license.grace_days || 7,
          type: "grace"
        });

        await query(
          `UPDATE product_licenses 
           SET expiry_notified = TRUE,
               last_grace_email_sent = CURRENT_DATE,
               updated_at = NOW()
           WHERE license_id = $1`,
          [license.license_id],
          { isWrite: true }
        );
      }

      // ====================================================
      // 3️⃣ DAILY GRACE REMINDER (FIXED - NO SPAM)
      // ====================================================
      if (
        now > expiry &&
        now < graceEnd &&
        license.expiry_notified &&
        toDateString(license.last_grace_email_sent) !== today
      ) {
        await sendLicenseAlertEmail({
          customerName: "Admin",
          productName,
          daysLeft: Math.max(graceLeft, 0),
          type: "grace"
        });

        await query(
          `UPDATE product_licenses 
           SET last_grace_email_sent = CURRENT_DATE,
               updated_at = NOW()
           WHERE license_id = $1`,
          [license.license_id],
          { isWrite: true }
        );
      }

      // ====================================================
      // 4️⃣ FINAL EXPIRY (ONCE)
      // ====================================================
      if (
        now >= graceEnd &&
        !license.closure_notified
      ) {
        await sendLicenseAlertEmail({
          customerName: "Admin",
          productName,
          type: "final"
        });

        await query(
          `UPDATE product_licenses
           SET status = 'expired',
               closure_notified = TRUE,
               updated_at = NOW()
           WHERE license_id = $1`,
          [license.license_id],
          { isWrite: true }
        );
      }

    } catch (err) {
      console.error(`❌ Error processing license ${license.license_id}`, err);
    }
  }
}

module.exports = startLicenseCron;