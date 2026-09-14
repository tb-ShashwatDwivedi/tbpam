

export const getRowsData = (form, ...inputs) => {
    const allRows = [...form.querySelectorAll('div[role="row"][data-id]')].filter((row) => {
        return row.querySelector('input').checked;
    });
    const rowsData = allRows.map((row) => {
        const data = {
            id: row.getAttribute('data-id'),
        };
        inputs.forEach((input) => {
            data[input] = row.querySelector(`div[data-field="${input}"]`)?.innerText || "";
        });
        return data
    })
    return rowsData
}