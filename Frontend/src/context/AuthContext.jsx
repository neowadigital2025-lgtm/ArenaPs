import { createContext, useState, useContext, useEffect } from 'react';
import api from '../api/axios';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [authError, setAuthError] = useState('');

    useEffect(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');

        let isMounted = true;

        api.get('/me')
            .then(({ data }) => {
                if (isMounted) setUser(data.data);
            })
            .catch((error) => {
                if (!isMounted) return;

                if (error.response?.status === 401) {
                    setUser(null);
                } else {
                    setAuthError('Sesi tidak dapat diverifikasi. Periksa koneksi ke server.');
                }
            })
            .finally(() => {
                if (isMounted) setIsLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, []);

    const login = (userData) => {
        setUser(userData);
        setAuthError('');
    };

    const logout = () => {
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, login, logout, isLoading, authError }}>
        {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
