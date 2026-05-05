// import React from "react";
// import { Grid } from "@mui/material";
// import { DataGrid } from "@mui/x-data-grid";

// function usersTable() {
//   const datatableData = [
//     ["Joe James", "Example Inc.", "Yonkers", "NY"],
//     ["John Walsh", "Example Inc.", "Hartford", "CT"],
//     ["Bob Herm", "Example Inc.", "Tampa", "FL"],
//     ["James Houston", "Example Inc.", "Dallas", "TX"],
//     ["Prabhakar Linwood", "Example Inc.", "Hartford", "CT"],
//     ["Kaui Ignace", "Example Inc.", "Yonkers", "NY"],
//     ["Esperanza Susanne", "Example Inc.", "Hartford", "CT"],
//     ["Christian Birgitte", "Example Inc.", "Tampa", "FL"],
//     ["Meral Elias", "Example Inc.", "Hartford", "CT"],
//     ["Deep Pau", "Example Inc.", "Yonkers", "NY"],
//     ["Sebastiana Hani", "Example Inc.", "Dallas", "TX"],
//     ["Marciano Oihana", "Example Inc.", "Yonkers", "NY"],
//     ["Brigid Ankur", "Example Inc.", "Dallas", "TX"],
//     ["Anna Siranush", "Example Inc.", "Yonkers", "NY"],
//     ["Avram Sylva", "Example Inc.", "Hartford", "CT"],
//     ["Serafima Babatunde", "Example Inc.", "Tampa", "FL"],
//     ["Gaston Festus", "Example Inc.", "Tampa", "FL"],
//   ];

//   // Columns
//   const columns = [
//     { field: "name", headerName: "Name", flex: 1 },
//     { field: "company", headerName: "Company", flex: 1 },
//     { field: "city", headerName: "City", flex: 1 },
//     { field: "state", headerName: "State", flex: 1 },
//   ];

//   // Convert array to DataGrid row format
//   const rows = datatableData.map((row, index) => ({
//     id: index + 1,
//     name: row[0],
//     company: row[1],
//     city: row[2],
//     state: row[3],
//   }));

//   return (
//     <>
//       <Grid item xs={12}>
//         <h2>Users List</h2>
//         <div style={{ height: 600, width: "100%" }}>
//           <DataGrid
//             rows={rows}
//             columns={columns}
//             pageSize={10}
//             rowsPerPageOptions={[5, 10, 20]}
//             checkboxSelection
//           />
//         </div>
//       </Grid>
//     </>
//   );
// }

// export default usersTable;
