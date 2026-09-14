import { useEffect, useState } from "react";
import { api } from "../tb-shared";


export const useFetchData = (url, deps) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const backendUrl = localStorage.getItem('BACKEND_URL');

    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true);
                setError(null);
                const response = await api.get(backendUrl + url);
                setData(response.data);
            } catch (err) {
                setError(err?.response?.data?.message || err?.message || "An error occurred");
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [url, ...deps]);

    return { data, loading, error };
}