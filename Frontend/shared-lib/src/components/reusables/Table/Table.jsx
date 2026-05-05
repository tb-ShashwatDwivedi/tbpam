import React from "react";
import { Flex, Table as RadixTable } from "@radix-ui/themes";
// import { useDarkMode } from "../../../context/DarkModeContext";

const Table = ({
  headerCells,
  bodyCells,
  setPaginationModel,
  total,
  paginationModel,
  max,
  pagination = false,
  disableCheckbox,
  largeRowSize = false,
}) => {
  // const { theme } = useDarkMode();

  const getRowId = (row) =>
    row?.id ||
    row?.realmId ||
    row?.kid ||
    row?.alias ||
    row?.mac ||
    row?.pid ||
    row?.internalId;

  const rowsToRender = bodyCells.map((row) => ({ ...row, _rowId: getRowId(row) }));

  const renderHeader = () => (
    <RadixTable.Row>
      {!disableCheckbox && <RadixTable.ColumnHeaderCell>✓</RadixTable.ColumnHeaderCell>}
      {headerCells.map((cell) => (
        <RadixTable.ColumnHeaderCell key={cell.field}>{cell.headerName}</RadixTable.ColumnHeaderCell>
      ))}
    </RadixTable.Row>
  );

  const renderBody = () => (
    rowsToRender.map((row, rowIndex) => (
      <RadixTable.Row key={row._rowId}>
        {!disableCheckbox && <RadixTable.Cell><input type="checkbox" /></RadixTable.Cell>}
        {headerCells.map((cell) => (
          <RadixTable.Cell key={cell.field + row._rowId}>
            {row[cell.field]}
          </RadixTable.Cell>
        ))}
      </RadixTable.Row>
    ))
  );

  return (
    <Flex direction="column" style={{ width: "100%", margin: "1rem 0", overflow: largeRowSize ? "visible" : "auto" }}>
      <RadixTable.Root
        variant="surface"
        size={largeRowSize ? "3" : "2"}
        style={{
          width: "100%",
          borderRadius: "6px",
        }}
      >
        <RadixTable.Header>
          {renderHeader()}
        </RadixTable.Header>
        <RadixTable.Body>
          {renderBody()}
        </RadixTable.Body>
      </RadixTable.Root>

      {pagination && (
        <Flex justify="end" mt="3">
          <select
            value={paginationModel?.page ?? 0}
            onChange={(e) => {
              const page = Number(e.target.value);
              setPaginationModel({ ...paginationModel, page });
            }}
          >
            {Array.from({ length: Math.ceil(total / max) }, (_, i) => (
              <option key={i} value={i}>
                Page {i + 1}
              </option>
            ))}
          </select>
        </Flex>
      )}
    </Flex>
  );
};

export default React.memo(Table);
