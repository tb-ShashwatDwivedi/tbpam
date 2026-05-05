export const formatDate = (dateString) => {
    if (!dateString) return '';
    const dt = new Date(dateString);
    try {
        return dt.toLocaleString("en-US");
    } catch (error) {
        return dateString; // Return original string if parsing fails
    }
};