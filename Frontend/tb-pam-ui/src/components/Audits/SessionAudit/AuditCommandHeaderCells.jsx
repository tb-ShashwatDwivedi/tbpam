export const AuditCommandHeaderCells = () => {
  return [
    {
      key: "input",
      header: "Command",
      flex: 1,
    },
    {
      key: "address",
      header: "Risk Level",
      flex: 1,
      renderCell : (row)=> row?.row?.risk_level?.label === "Accept" ? <span>Accept</span> : <span>Reject</span>
    },
    {
      key: "user",
      header: "User",
      flex: 1,
    },
    {
      key: "asset",
      header: "Asset",
      flex: 1,      
    },
    {
      key: "account",
      header: "Account",
      flex: 1,
      renderCell: (row) => <span>{row?.row?.account}</span>,
    },
    {
      key: "session",
      header: "Session",
      flex: 1,      
    },
    {
      key: "timestamp",
      header: "Date time",
      flex: 1,      
    },
    
  ];
};
