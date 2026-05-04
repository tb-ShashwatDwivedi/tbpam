import { formatDate } from "../../../utils/format_date";

export const FileTransferHeaderCells = () => {
  return [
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
    },
    {
      key: "operate",
      header: "Operate",
      flex: 1,  
      renderCell: (row)=> row?.row?.operate?.label  
    },
    {
      key: "filename",
      header: "File Name",
      flex: 1,      
    },
    {
      key: "date_start",
      header: "Date start",
      flex: 1, 
      renderCell: (row) => {
        return formatDate(row?.row?.date_start)
      }
    },
    {
      key: "is_success",
      header: "Success",
      flex: 1,
      renderCell: (row) => row?.row?.is_success === true ? <span className="table-fields bg-green-600">Yes</span> : <span className="table-fields bg-red-600">No</span>      
    },  
    
  ];
};
