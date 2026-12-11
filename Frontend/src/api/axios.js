import axios from 'axios';

const apiBaseUrl = new URL(import.meta.env.VITE_API_URL);
const localHosts = ['localhost', '127.0.0.1'];

if (
    localHosts.includes(window.location.hostname) &&
    localHosts.includes(apiBaseUrl.hostname)
) {
    apiBaseUrl.hostname = window.location.hostname;
}

const csrfCookieUrl = new URL(
    apiBaseUrl.pathname.replace(/\/api\/?$/, '/sanctum/csrf-cookie'),
    apiBaseUrl.origin
).toString();

const api = axios.create({
    baseURL: apiBaseUrl.toString(),
    withCredentials: true,
    withXSRFToken: true,
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    },
});

export const getCsrfCookie = () => axios.get(csrfCookieUrl, {
    withCredentials: true,
    withXSRFToken: true,
});

export default api;
