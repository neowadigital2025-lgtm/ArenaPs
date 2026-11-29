import { useState } from 'react';
import api from './api/axios';

export default function App() {
  const [hasil, setHasil] = useState('Belum dites');

  const tesKoneksi = async () => {
    try {
      setHasil('Sedang menghubungi Laravel...');
      // Ganti '/user' atau '/login' dengan salah satu route GET/POST yang ada di api.php kamu
      const response = await api.get('/test'); 
      setHasil('BERHASIL! Respon Laravel: ' + JSON.stringify(response.data));
    } catch (error) {
      if (error.response) {
        // Jika muncul error 401/404/405, artinya KONEKSI SUDAH TEMBUS ke Laravel!
        setHasil(`TEMBUS KE LARAVEL! (Status ${error.response.status}): ` + JSON.stringify(error.response.data));
      } else {
        // Jika Network Error, biasanya Laravel belum jalan atau terblokir CORS
        setHasil('GAGAL KONEK (Cek php artisan serve atau CORS): ' + error.message);
      }
    }
  };

  return (
    <div style={{ padding: '40px', fontFamily: 'sans-serif' }}>
      <h2>Tes Koneksi React ke Laravel</h2>
      <button 
        onClick={tesKoneksi}
        style={{ padding: '10px 20px', fontSize: '16px', cursor: 'pointer' }}
      >
        Klik untuk Tes API
      </button>
      
      <pre style={{ marginTop: '20px', background: '#f4f4f4', padding: '15px' }}>
        {hasil}
      </pre>
    </div>
  );
}
