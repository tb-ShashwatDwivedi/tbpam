import Swal from "sweetalert2";
import axios from "axios";
import { getBackendAPI } from "../config/getBackendAPI";

const handleCSVDownload = async (search, setIsDownloading, isDownloading, baseUrl) => {
        if(isDownloading === true)return;
        setIsDownloading(true);

        let apiUrl = await getBackendAPI();
        try {
            if(apiUrl)apiUrl += `${baseUrl}?search=${search}`;
            const response = await axios.get(apiUrl);
            
            // Get the file URL from the response
            const fileUrl = response.data.fileUrl;
            
            if(!fileUrl){
                alert("something went wrnog, please try again");
                return;
            }
        
            console.log('hre coms the link: ', fileUrl);
            
            // Create an invisible anchor element
            const link = document.createElement('a');
            
            // Set the href to the file URL and specify download attribute
            link.href = fileUrl;
            link.target = '_blank';
            link.download = fileUrl.split('/').pop();  // This will set the filename to the last part of the URL
            
            // Append the link to the body (required for some browsers)
            document.body.appendChild(link);
            
            // Trigger the click event on the link to start the download
            link.click();
            
            // Remove the link from the DOM after the click (cleanup)
            document.body.removeChild(link);
        
            // Show success message
            Swal.fire({
                toast: true,
                position: "bottom-right",
                icon: "success",
                title: "CSV downloaded successfully",
                showConfirmButton: false,
                timer: 10000,
            });
        
        } catch (error) {
            console.error('Error downloading CSV:', error);
            Swal.fire({
            toast: true,
            position: "bottom-right",
            icon: "error",
            title: "Failed to download CSV",
            showConfirmButton: false,
            timer: 3000,
            });
        } finally {
            setIsDownloading(false);
        }
    };

export default handleCSVDownload;

export const handleOfflineCSVDownload  = (e) =>{
        const button = e.target;
        const accordion = button?.closest('.accordion');

        if (!accordion) return;

        // Get all column headers
        const columns = Array.from(
            accordion?.querySelectorAll('.MuiDataGrid-columnHeader')
        ).map(el => el.innerText.trim());

        // Get all cells
        const cells = Array.from(
            accordion?.querySelectorAll('.MuiDataGrid-cell')
        ).map(el => el.innerText.trim());

        // Split cells into rows (assuming fixed column count)
        const rows = [];
        for (let i = 0; i < cells.length; i += columns.length) {
            rows.push(cells.slice(i, i + columns.length));
        }

        // Convert to CSV string
        const csvContent = [
            columns.join(','),
            ...rows.map(row => row.map(val => `"${val.replace(/"/g, '""')}"`).join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", "switches.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }