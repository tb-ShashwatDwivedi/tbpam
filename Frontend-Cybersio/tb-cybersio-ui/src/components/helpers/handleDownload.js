import axios from "axios";

export const handleDownload = async (search) => {
  try {
    const response = await axios.get(
      localStorage.getItem("BACKEND_URL") + "/api/auditlogs/download",
      {
        params: { search: search },
        responseType: "blob", 
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        },
      }
    );

    const url = window.URL.createObjectURL(new Blob([response.data]));

    const link = document.createElement("a");
    link.href = url;

    // Extract filename from backend header
    const contentDisposition = response.headers["content-disposition"];
    let fileName = "cybersio-audit-logs.csv";
    console.log("contentDisposition",contentDisposition);
    if (contentDisposition) {
      const match = contentDisposition.match(/filename="(.+)"/);
      console.log("match",match);
      if (match) fileName = match[1];
    }

    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    console.error("Download error:", error);
  }
};