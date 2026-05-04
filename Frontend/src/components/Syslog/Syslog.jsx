import { LinearAccordion } from "@tb/cybersio-platform-shared";
import SyslogConfiguration from "./SyslogConfiguration";
// import Email from "./Email/Email";
// import SftpFileTransferAuditLogs from "./SftpFileTransferAuditLogs/SftpFileTransferAuditLogs";

// const components = [
//   {
//     id: 1,
//     label: "Syslog Configuration",
//     key: "syslog",
//     component: () => <SyslogConfiguration />,
//   },
//   // {
//   //   id: 2,
//   //   label: "Email",
//   //   key: "email",
//   //   component: () => <Email />,
//   // },
//   // {
//   //   id: 3,
//   //   label: "SFTP File Transfer Audit Logs",
//   //   key: "sftp-file-transfer",
//   //   component: () => <SftpFileTransferAuditLogs />,
//   // },
// ];

const Syslog = () => {
  return (
    <div className="p-4">
 
      <SyslogConfiguration/>
    </div>
  );
};

export default Syslog;
