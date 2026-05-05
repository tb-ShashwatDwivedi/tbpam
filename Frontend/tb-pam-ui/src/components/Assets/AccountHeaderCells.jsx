export const HostAccountHeaderCells = (setFormValues, formValues) => {
    return [
        {
          key: "name",
          header: "Account Name",
          sortable: true,
        },
        {
          key: "username",
          header: "Username",
          sortable: true,
        },
        {
          key: "privileged",
          header: "Privileged",
          sortable: true,
        },
        {
          key: "remove",
          header: "Remove",
          renderCell: (row) => (
            <button
              className="btn btn-sm btn-error"
              onClick={(e) => {
                e.stopPropagation(); // prevent row click
                setFormValues({
                  ...formValues,
                  accounts: formValues.accounts.filter(
                    (item) => item.name !== row?.row?.name
                  ),
                });
              }}
            >
              Remove
            </button>
          ),
        },
      ];   
}