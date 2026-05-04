export const paginationHelper = ({
    data = [],
    page = 0,
    limit = 10,
    search = "",
    searchable = []
}) => {

    let filteredData = data;

    if (search && searchable.length > 0) {
        const lowerSearch = search.toLowerCase();

        filteredData = data.filter(item =>
            searchable.some(key =>
                String(item[key] ?? "")
                    .toLowerCase()
                    .includes(lowerSearch)
            )
        );
    }

    const totalRecords = filteredData.length;
    const totalPages = Math.ceil(totalRecords / limit);
    const currentPage = page;

    const startIndex = currentPage * limit;
    const endIndex = startIndex + limit;

    const paginatedData = filteredData.slice(startIndex, endIndex);

    return {
        data: paginatedData,
        pagination: {
            totalRecords,
            totalPages,
            currentPage,
            limit,
            hasNextPage: currentPage + 1 < totalPages,
            hasPreviousPage: currentPage > 0
        }
    };
};
