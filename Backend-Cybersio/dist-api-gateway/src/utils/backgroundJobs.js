const axios = require('axios');
const https = require('https');
const dotenv = require('dotenv');
dotenv.config();

const { sendEmailNotification, createITSMTicket } = require('./notification');

const username = process.env.USERNAME_SIEM;
const password = process.env.PASSWORD_SIEM;

const auth = {
  username,
  password
};

const headers = {
  'Content-Type': 'application/json'
};

const httpsAgent = new https.Agent({
  rejectUnauthorized: false
});

const getSeverity = (level) => {
    if (level >= 12) return "Critical";
    if (level >= 10) return "High";
    if (level >= 5) return "Medium";
    if (level >= 1) return "Low";
    return "Unknown";
  };
  
  
/*
================================================
ALERT TEMPLATE GENERATOR
================================================
*/
function generateAlertBlock(source) {

  console.log(source);

    const agentIp = source?.agent?.ip;
    const agentName = source?.agent?.name;
    const agentId = source?.agent?.id;
  
    const isAgentBased = agentIp && agentName && agentId;
  
    const alertName = source?.decoder?.name || source?.rule?.description || "Security Alert";
    const description = source?.rule?.description || "Security alert triggered";
  
    const timestamp = source?.timestamp || source?.["@timestamp"] || "N/A";
    // const severity = source?.rule?.level || "N/A";
    // const severity = severityMap[source?.rule?.level] || source?.rule?.level;
    const severity = getSeverity(source?.rule?.level) || source?.rule?.level;
    const ruleId = source?.rule?.id || "N/A";
    const ruleLevel = source?.rule?.level || "N/A";
  
    const channel = source?.data?.win?.system?.channel || "N/A";
    const systemTime = source?.data?.win?.system?.systemTime || "N/A";
    const storePath = source?.data?.win?.eventdata?.storePath || "N/A";
  
    const location = source?.location || "N/A";
    const inputType = source?.input?.type || "N/A";
    const id = source?.id || source?._id || "N/A";
  
    const srcIP = source?.data?.src_ip || "N/A";
    const device = source?.data?.device_name || source?.data?.device_model || "N/A";
    const Full_log = source?.full_log || "N/A";
  
    // const script =
    //   source?.data?.script ||
    //   source?.data?.command ||
    //   source?.data?.message ||
    //   "N/A";
  
    return `
  <div style="margin-bottom:40px;border:1px solid #000;font-family:Arial">
  
  <table width="100%" border="1" cellpadding="8" cellspacing="0" style="border-collapse:collapse">
  
  <!-- ALERT NAME -->
  <tr style="background:#c00000;color:white;font-weight:bold;text-align:center">
  <td colspan="2">Alert Name</td>
  </tr>
  
  <tr style="background:#e6e6e6;text-align:center;font-weight:bold">
  <td colspan="2">${alertName}</td>
  </tr>
  
  <!-- ALERT DESCRIPTION -->
  <tr style="background:#c00000;color:white;font-weight:bold;text-align:center">
  <td colspan="2">Alert Description</td>
  </tr>
  
  <tr>
  <td colspan="2">
  <b>Alert Description:</b> ${description}
  </td>
  </tr>
  
  <!-- ALERT SUMMARY -->
  <tr style="background:#c00000;color:white;font-weight:bold;text-align:center">
  <td colspan="2">Alert Summary</td>
  </tr>
  
  <tr><td><b>Alert ID</b></td><td>${id}</td></tr>
  <tr><td><b>Alert Date and Time</b></td><td>${timestamp}</td></tr>
  <tr><td><b>Severity</b></td><td>${severity}</td></tr>
  <tr><td><b>Rule ID</b></td><td>${ruleId}</td></tr>
  <tr><td><b>Rule Level</b></td><td>${ruleLevel}</td></tr>
  
  ${
    isAgentBased
    ? `
  <tr><td><b>Agent Name</b></td><td>${agentName}</td></tr>
  <tr><td><b>Agent IP</b></td><td>${agentIp}</td></tr>
  <tr><td><b>Agent ID</b></td><td>${agentId}</td></tr>
  `
    : `
  <tr><td><b>Source IP</b></td><td>${srcIP}</td></tr>
  <tr><td><b>Device</b></td><td>${device}</td></tr>
  `
  }
  
  <tr><td><b>Channel</b></td><td>${channel}</td></tr>
  <tr><td><b>System Time</b></td><td>${systemTime}</td></tr>
  <tr><td><b>Location</b></td><td>${location}</td></tr>
  <tr><td><b>Input Type</b></td><td>${inputType}</td></tr>
  <!-- <tr><td><b>Store Path</b></td><td>${storePath}</td></tr> -->
  <tr>
  <td width="30%"><b>Store Path</b></td>
  <td width="70%" style="word-break:break-all;">
    ${storePath}
  </td>
</tr>

<td colspan="2">${Full_log}</td>
  
  
  
  </table>
  
  </div>
  `;
  }


/*
================================================
MAIN ALERT FUNCTION
================================================
*/

const getAgentRulesSpecificOrAbove = async () => {

  try {

    const apiUrl = `${process.env.TBSIEM_INDEXER}tbsiem-*/_search`;

    const requestData = {
      size: 1000,
      query: {
        bool: {
          must: [
            {
              range: {
                timestamp: {
                  gte: "now-1m",
                  lte: "now"
                }
              }
            },
            {
              range: {
                "rule.level": {
                  gte: process.env.SIEM_RULE_LEVEL
                }
              }
            }
          ]
        }
      }
    };

    const response = await axios.post(apiUrl, requestData, {
      headers,
      auth,
      httpsAgent
    });

    const hits = response?.data?.hits?.hits;

    if (!hits || hits.length === 0) {
      return {
        status: 200,
        message: "No alerts found"
      };
    }

    let combinedHtml = `
      <div style="font-family:Arial;">
        <h2 style="color:#c00000;">
           CyberSIO tbSIEM Alerts (${hits.length})
        </h2>
      `;

    let successfulTickets = 0;
    let errors = [];

    for (const hit of hits) {

      const source = hit?._source;

      combinedHtml += generateAlertBlock(source);

      try {

        const ticket = await createITSMTicket(source, 'SIEM');

        if (ticket?.success) successfulTickets++;

      } catch (err) {

        errors.push({
          rule_id: source?.rule?.id,
          error: err.message
        });

      }

    }

    combinedHtml += `</div>`;

    await sendEmailNotification({
      to: process.env.ALERT_RECIPIENT_EMAIL.split(','),
      subject: ` ${hits.length} SIEM Alerts Detected`,
      html: combinedHtml
    }, 'SIEM');



    return {
      status: 200,
      total_alerts: hits.length,
      successful_tickets: successfulTickets,
      errors
    };

  } catch (error) {

    console.error("Error fetching alerts:", error.message);

    return {
      status: 500,
      message: error.message
    };

  }

};



module.exports = {
  getAgentRulesSpecificOrAbove
};