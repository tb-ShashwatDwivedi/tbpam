export const formatDate = (date) => {
    if (!date) return "-";
    const iso = date
      .replace(/\//g, "-")
      .replace(" ", "T")
      .replace(" +", "+");
    const dateObj = new Date(iso);
    if (isNaN(dateObj)) return "-";
  
    const datePart = dateObj.toLocaleDateString("en-GB", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    });
  
    const timePart = dateObj.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
  
    return `${datePart} ${timePart}`;
  };


  
  